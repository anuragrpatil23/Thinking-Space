// ⚠ SECURITY-CRITICAL — the windows themselves: a new one, which one this is, and its light or dark material.
// A new window stays in the profile of the window that asked; the page cannot name another.
// For user-requested changes: explain the risk in plain language and get an
// explicit yes first (docs/contracts/SECURITY.md § Security-critical files).

import { BrowserWindow, ipcMain, nativeTheme } from 'electron';
import type { ElectronCapacitorApp } from '../setup';

export function registerWindowsIpcBlock(myCapacitorApp: Pick<ElectronCapacitorApp, 'createWindow' | 'getProfileIdForWebContents' | 'getWindowContextForWebContents'>): void {
  ipcMain.handle('window:new', async (event, route?: string) => {
    // A new window stays in the profile of the window that asked for it.
    await myCapacitorApp.createWindow(route, myCapacitorApp.getProfileIdForWebContents(event.sender));
  });

  ipcMain.on('window:context:getSync', (event) => {
    event.returnValue = myCapacitorApp.getWindowContextForWebContents(event.sender);
  });

  // The macOS window vibrancy material follows nativeTheme, not the renderer's
  // CSS theme. The renderer reports its resolved scheme here so the native blur
  // renders light for light mode and dark for dark mode (uiThemeOrch calls this
  // whenever the app theme/color mode changes).
  //
  // `nativeTheme.themeSource` is app-global, but each profile window can pick its
  // own color mode (theme is per-profile via partitioned localStorage). So we
  // remember every window's reported mode and only drive the global themeSource
  // from the *focused* window — otherwise a background profile window loading its
  // (different) theme would flip the vibrancy of the window the user is actually
  // looking at. Re-applying on focus restores each window's own mode as it comes
  // forward.
  const nativeColorModeByWindowIdBlock = new Map<number, 'light' | 'dark' | 'system'>();

  // Which window last held focus. When the whole app is in the background there
  // is no focused window, so a report would otherwise be dropped and the native
  // vibrancy would keep the old scheme until the user clicked back in — the
  // auto light/dark flip visibly landing on focus instead of when it happened.
  // Attributing an unfocused report to the last-focused window fixes that
  // without letting a background profile window steal the material.
  let lastFocusedWindowIdBlock: number | null = null;

  ipcMain.handle('window:set-native-color-mode', (event, mode: unknown) => {
    const normalized = mode === 'dark' ? 'dark' : mode === 'light' ? 'light' : 'system';
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) {
      nativeTheme.themeSource = normalized;
      return;
    }
    const isFirstReport = !nativeColorModeByWindowIdBlock.has(win.id);
    nativeColorModeByWindowIdBlock.set(win.id, normalized);
    if (isFirstReport) {
      win.on('focus', () => {
        lastFocusedWindowIdBlock = win.id;
        nativeTheme.themeSource = nativeColorModeByWindowIdBlock.get(win.id) ?? 'system';
      });
      win.on('closed', () => {
        nativeColorModeByWindowIdBlock.delete(win.id);
        if (lastFocusedWindowIdBlock === win.id) lastFocusedWindowIdBlock = null;
      });
    }
    const appIsUnfocused = !BrowserWindow.getFocusedWindow();
    const ownsTheMaterial =
      win.isFocused() ||
      (appIsUnfocused &&
        (lastFocusedWindowIdBlock === null || lastFocusedWindowIdBlock === win.id));
    if (ownsTheMaterial) {
      if (appIsUnfocused) lastFocusedWindowIdBlock = win.id;
      nativeTheme.themeSource = normalized;
    }
  });
}
