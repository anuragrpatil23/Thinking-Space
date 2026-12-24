// The menu bar and the Dock icon's menu.
//
// The bar has no commands of its own: an item presses the key the page already answers to, or
// opens an address the page already has (docs/reference/blocks/electron-main.md).

import { app, BrowserWindow, dialog, Menu, type BaseWindow, type MenuItem, type MenuItemConstructorOptions } from 'electron';
import { displayNameBlock, PLATFORM_NAME_BLOCK } from './appIdentityBlock';
import { provisionCliBlock } from './cliProvisionBlock';
import { showProblemsInFinderBlock } from './problemsBlock';

interface PageKeyBlock { key: string; code: string; shiftKey?: boolean }

/** The page's own answer to a key, run in it. True when the page took it. Every value is written in this file. */
export function pressKeyScriptBlock(key: PageKeyBlock, isMac: boolean): string {
  const init = { ...key, metaKey: isMac, ctrlKey: !isMac, bubbles: true, cancelable: true };
  return `!(document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', ${JSON.stringify(init)}))`;
}

const pageOf = (window: BaseWindow | undefined) => (window instanceof BrowserWindow && !window.isDestroyed() ? window : null);

/** An item that presses a key in the page. `otherwise` is what the window does when the page does not take it. */
function keyItem(label: string, accelerator: string, key: PageKeyBlock, otherwise?: (window: BaseWindow) => void): MenuItemConstructorOptions {
  return {
    label,
    accelerator,
    click: (_item, window) => {
      if (!window) return;
      const page = pageOf(window);
      const pressed = page && !page.webContents.isCrashed()
        ? page.webContents.executeJavaScript(pressKeyScriptBlock(key, process.platform === 'darwin'), true).catch(() => false)
        : Promise.resolve(false);
      void pressed.then((isTaken) => { if (!isTaken && !window.isDestroyed()) otherwise?.(window); });
    },
  };
}

/** An item that opens a place, in a new window when none is open. */
function placeItem(label: string, route: string, openWindow: () => void, accelerator?: string): MenuItemConstructorOptions {
  const go = (window: BrowserWindow) => { void window.webContents.executeJavaScript(`location.hash = ${JSON.stringify(route)};0`, true).catch(() => undefined); };
  return {
    label,
    ...(accelerator ? { accelerator } : {}),
    click: (_item, window) => {
      const page = pageOf(window);
      if (page) return go(page);
      app.once('browser-window-created', (_event, opened) => { opened.webContents.once('did-finish-load', () => go(opened)); });
      openWindow();
    },
  };
}

export function appMenuBarTemplateBlock(openWindow: () => void): (MenuItemConstructorOptions | MenuItem)[] {
  // macOS's own app menu, with this copy's name: the ready-made one would say the package's name.
  const macAppMenu: MenuItemConstructorOptions = {
    label: displayNameBlock(),
    submenu: [
      { role: 'about', label: `About ${displayNameBlock()}` },
      { type: 'separator' },
      placeItem('Settings…', '/settings', openWindow, 'CmdOrCtrl+,'),
      { type: 'separator' },
      { role: 'services' },
      { type: 'separator' },
      { role: 'hide', label: `Hide ${displayNameBlock()}` },
      { role: 'hideOthers' },
      { role: 'unhide' },
      { type: 'separator' },
      { role: 'quit', label: `Quit ${displayNameBlock()}` },
    ],
  };
  if (displayNameBlock() !== PLATFORM_NAME_BLOCK) {
    app.setAboutPanelOptions({ applicationName: displayNameBlock(), credits: `Built on ${PLATFORM_NAME_BLOCK} platform` });
  }
  return [
    process.platform === 'darwin' ? macAppMenu : { role: 'fileMenu' },
    {
      label: 'File',
      submenu: [
        placeItem('New Note', '/new-thought', openWindow),
        keyItem('New Tab', 'CmdOrCtrl+T', { key: 't', code: 'KeyT' }),
        { label: 'New Window', accelerator: 'CmdOrCtrl+N', click: () => openWindow() },
        { type: 'separator' },
        // The page takes ⌘W, also for its last tab; a window without the app's page is closed by it.
        keyItem('Close Tab', 'CmdOrCtrl+W', { key: 'w', code: 'KeyW' }, (window) => window.close()),
        { label: 'Close Window', click: (_item, window) => window?.close() },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'pasteAndMatchStyle' },
        { role: 'delete' },
        { role: 'selectAll' },
        { type: 'separator' },
        keyItem('Find…', 'CmdOrCtrl+F', { key: 'f', code: 'KeyF' }),
        { type: 'separator' },
        { label: 'Substitutions', submenu: [{ role: 'showSubstitutions' }, { type: 'separator' }, { role: 'toggleSmartQuotes' }, { role: 'toggleSmartDashes' }, { role: 'toggleTextReplacement' }] },
        { label: 'Speech', submenu: [{ role: 'startSpeaking' }, { role: 'stopSpeaking' }] },
      ],
    },
    {
      label: 'View',
      submenu: [
        keyItem('Show or Hide Sidebar', 'CmdOrCtrl+\\', { key: '\\', code: 'Backslash' }),
        { type: 'separator' },
        keyItem('Refresh', 'CmdOrCtrl+R', { key: 'r', code: 'KeyR' }, (window) => pageOf(window)?.webContents.reload()),
        { label: 'Reload Window', click: (_item, window) => pageOf(window)?.webContents.reloadIgnoringCache() },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        // Without its ⌘0: in the app that key is Home.
        { label: 'Actual Size', click: (_item, window) => pageOf(window)?.webContents.setZoomLevel(0) },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      // The places every copy has. A person's own tabs and their order are the page's: Quick Search has them all.
      label: 'Go',
      submenu: [
        keyItem('Back', 'CmdOrCtrl+[', { key: '[', code: 'BracketLeft' }),
        keyItem('Forward', 'CmdOrCtrl+]', { key: ']', code: 'BracketRight' }),
        { type: 'separator' },
        placeItem('Home', '/', openWindow, 'CmdOrCtrl+0'),
        placeItem('Thinking Space', '/thinking-space', openWindow),
        placeItem('Reading', '/reading', openWindow),
        placeItem('Graph', '/vault-graph', openWindow),
        { type: 'separator' },
        keyItem('Quick Search…', 'CmdOrCtrl+K', { key: 'k', code: 'KeyK' }),
      ],
    },
    {
      label: 'Tools',
      submenu: [
        { label: process.platform === 'darwin' ? 'Show Error Log in Finder' : 'Show Error Log', click: () => showProblemsInFinderBlock() },
        {
          label: 'Install CLI Tool',
          click: async () => {
            try {
              // The same step every launch runs (cliProvisionBlock.ts), on demand.
              const result = await provisionCliBlock();
              if (result.errors.length > 0) throw new Error(result.errors.join('\n'));
              dialog.showMessageBox({
                type: 'info',
                title: 'CLI Installed',
                message: `thinkspc CLI installed successfully.`,
                detail: `CLI installed at ${result.shimPath}\n\nYou can now run 'thinkspc' from a terminal. It works on the vault selected in the app.\n\nIf the terminal says "command not found", add ~/.local/bin to your PATH.`,
              });
            } catch (err) {
              dialog.showErrorBox(
                'CLI Install Failed',
                err instanceof Error ? err.message : String(err),
              );
            }
          },
        },
      ],
    },
    { role: 'windowMenu' },
    // The system puts its search of every menu in here.
    { role: 'help', submenu: [] },
  ];
}

export function configureDockMenuBlock(openWindow: () => void): void {
  if (process.platform !== 'darwin') return;
  app.dock?.setMenu(
    Menu.buildFromTemplate([
      { label: 'New Window', accelerator: 'CmdOrCtrl+N', click: openWindow },
      { type: 'separator' },
      { role: 'quit', label: `Quit ${displayNameBlock()}` },
    ]),
  );
}
