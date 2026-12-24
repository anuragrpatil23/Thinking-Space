// ⚠ SECURITY-CRITICAL — window creation and its sandbox flags (nodeIntegration:false,
// contextIsolation:true, sandbox:true). The content policy is in contentPolicyBlock.ts, what a
// web page in the app may do in webviewRulesBlock.ts, where a window may go in windowGuardBlock.ts.
// Weakening any of them lets malicious note/webview content reach the user's
// machine. For user-requested changes: explain the risk in plain language and
// get an explicit yes first (docs/contracts/SECURITY.md § Security-critical files).
// checkpoint-ship.sh refuses to ship builds that break these invariants.

import type { CapacitorElectronConfig } from '@capacitor-community/electron';
import {
  CapElectronEventEmitter,
  CapacitorSplashScreen,
  setupCapacitorElectronPlugins,
} from '@capacitor-community/electron';
import type { MenuItemConstructorOptions, WebContents } from 'electron';
import { app, BrowserWindow, Menu, MenuItem, Tray } from 'electron';
import electronIsDev from 'electron-is-dev';
import electronServe from 'electron-serve';
import windowStateKeeper from 'electron-window-state';
import { randomUUID } from 'crypto';
import { join } from 'path';
import type { AppPageBlock } from './lego_blocks/appPageOnlyIpcBlock';
import { guardAppWindowBlock } from './lego_blocks/windowGuardBlock';
import { displayNameBlock } from './lego_blocks/appIdentityBlock';
import { createExternalFileGrantsBlock, resolveExternalFileRouteBlock } from './lego_blocks/externalFileOpenBlock';
import { prepareProfileAppSessionBlock } from './lego_blocks/contentPolicyBlock';
import { attachAppContextMenuBlock } from './lego_blocks/contextMenusBlock';
import {
  DEFAULT_WINDOW_HEIGHT,
  DEFAULT_WINDOW_WIDTH,
  resolveSafeWindowBoundsBlock,
  applyMacWindowButtonsBlock,
  applyNativeMenuBarBlock,
  createAppIconBlock,
  dockIconBlock,
  hidesNativeMenuBarBlock,
  keepRoundedWindowBlock,
  usesConfiguredBackgroundBlock,
  windowChromeOptionsBlock,
} from './lego_blocks/windowShapeBlock';
import {
  DEFAULT_PROFILE_ID_BLOCK,
  getProfileAppPartitionBlock,
  getProfileBlock,
  resolveProfileVaultRootBlock,
} from './lego_blocks/profileRegistryBlock';

export interface AppWindowContextBlock {
  browserWindowId: number;
  sessionId: string;
  isMainWindow: boolean;
  isBackgroundAuthority: boolean;
}

// Define our class to manage our app.
export class ElectronCapacitorApp {
  private windows: BrowserWindow[] = [];
  /** Markdown files outside every vault that macOS handed over this session. */
  readonly externalFileGrants = createExternalFileGrantsBlock();
  private windowSessionIdById = new Map<number, string>();
  private windowProfileIdById = new Map<number, string>();
  private mainWindowId: number | null = null;
  private backgroundAuthorityWindowId: number | null = null;
  private SplashScreen: CapacitorSplashScreen | null = null;
  private TrayIcon: Tray | null = null;
  private CapacitorFileConfig: CapacitorElectronConfig;
  private TrayMenuTemplate: (MenuItem | MenuItemConstructorOptions)[] = [
    new MenuItem({ label: `Quit ${displayNameBlock()}`, role: 'quit' }),
  ];
  private AppMenuBarMenuTemplate: (MenuItem | MenuItemConstructorOptions)[] = [
    { role: process.platform === 'darwin' ? 'appMenu' : 'fileMenu' },
    { role: 'viewMenu' },
  ];
  private mainWindowState;
  private loadWebApp;
  private customScheme: string;
  private liveSourceUrl: string | null = null;

  constructor(
    capacitorFileConfig: CapacitorElectronConfig,
    trayMenuTemplate?: (MenuItemConstructorOptions | MenuItem)[],
    appMenuBarMenuTemplate?: (MenuItemConstructorOptions | MenuItem)[]
  ) {
    this.CapacitorFileConfig = capacitorFileConfig;

    this.customScheme = this.CapacitorFileConfig.electron?.customUrlScheme ?? 'capacitor-electron';

    if (trayMenuTemplate) {
      this.TrayMenuTemplate = trayMenuTemplate;
    }

    if (appMenuBarMenuTemplate) {
      this.AppMenuBarMenuTemplate = appMenuBarMenuTemplate;
    }

    // Setup our web app loader, this lets us load apps like react, vue, and angular without changing their build chains.
    this.loadWebApp = electronServe({
      directory: join(app.getAppPath(), 'app'),
      scheme: this.customScheme,
    });
  }

  // Helper function to load in the app.
  private async loadMainWindow(thisRef: ElectronCapacitorApp) {
    if (thisRef.liveSourceUrl) {
      await thisRef.windows[0].loadURL(thisRef.liveSourceUrl);
    } else {
      await thisRef.loadWebApp(thisRef.windows[0]);
    }
  }

  // Expose the first window for backward compatibility.
  getMainWindow(): BrowserWindow {
    return this.windows[0];
  }

  getWindowCount(): number {
    return this.windows.length;
  }

  isAppWindow = (window: BrowserWindow): boolean => this.windows.includes(window); // not a hidden reader or printer

  getWindowContextForWebContents(targetContents: WebContents): AppWindowContextBlock | null {
    const targetWindow = BrowserWindow.fromWebContents(targetContents);
    return targetWindow ? this.buildWindowContextBlock(targetWindow) : null;
  }

  getCustomURLScheme(): string {
    return this.customScheme;
  }

  /** Profile id owning a renderer's window; 'default' for anything untracked. */
  getProfileIdForWebContents(targetContents: WebContents): string {
    const targetWindow = BrowserWindow.fromWebContents(targetContents);
    return (targetWindow && this.windowProfileIdById.get(targetWindow.id)) ?? DEFAULT_PROFILE_ID_BLOCK;
  }

  /** App windows whose profile operates on the given vault root — used to
   *  route vault-scoped broadcast events (e.g. watcher changes) only to the
   *  windows that own that vault, never across profiles. */
  getWindowsForVaultRootBlock(vaultRoot: string): BrowserWindow[] {
    const targetRoot = join(vaultRoot, '.');
    const matches: BrowserWindow[] = [];
    for (const win of this.windows) {
      if (win.isDestroyed()) continue;
      const profileId = this.windowProfileIdById.get(win.id) ?? DEFAULT_PROFILE_ID_BLOCK;
      const profile = getProfileBlock(profileId);
      const ownedRoot = profile ? resolveProfileVaultRootBlock(profile) : null;
      if (ownedRoot && join(ownedRoot, '.') === targetRoot) matches.push(win);
    }
    return matches;
  }

  /** Opens a file handed to the app from outside (macOS `open-file`) as a new
   *  tab in a window whose profile owns the vault containing it. A markdown
   *  file outside every open vault is granted on its own and opens by its
   *  absolute path in the focused window; anything else is refused. */
  async openExternalFileBlock(filePath: string): Promise<boolean> {
    const openWindows = this.windows.filter((win) => !win.isDestroyed());
    const focused = BrowserWindow.getFocusedWindow();
    const ordered = focused && openWindows.includes(focused)
      ? [focused, ...openWindows.filter((win) => win !== focused)]
      : openWindows;

    for (const win of ordered) {
      const profile = getProfileBlock(this.windowProfileIdById.get(win.id) ?? DEFAULT_PROFILE_ID_BLOCK);
      const vaultRoot = profile ? resolveProfileVaultRootBlock(profile) : null;
      const route = vaultRoot ? resolveExternalFileRouteBlock(filePath, vaultRoot) : null;
      if (!route) continue;

      this.openRouteInWindowTabBlock(win, route);
      return true;
    }

    if (openWindows.length === 0) {
      const profile = getProfileBlock(DEFAULT_PROFILE_ID_BLOCK);
      const vaultRoot = profile ? resolveProfileVaultRootBlock(profile) : null;
      const route = vaultRoot ? resolveExternalFileRouteBlock(filePath, vaultRoot) : null;
      if (route) {
        await this.createWindow(route);
        return true;
      }
    }

    const externalRoute = this.externalFileGrants.grant(filePath);
    if (!externalRoute) return false;
    if (ordered.length > 0) {
      this.openRouteInWindowTabBlock(ordered[0], externalRoute);
    } else {
      await this.createWindow(externalRoute);
    }
    return true;
  }

  private openRouteInWindowTabBlock(win: BrowserWindow, route: string): void {
    if (win.isMinimized()) win.restore();
    if (!win.isVisible()) win.show();
    win.focus();
    if (win.webContents.isLoading()) {
      // The tab listener is not mounted yet; route the window as it loads.
      this.routeWindowAfterLoad(win, route);
    } else {
      const script = `window.dispatchEvent(new CustomEvent('ltm:workspace-open-route-in-new-tab', { detail: ${JSON.stringify(route)} }));`;
      void win.webContents.executeJavaScript(script, true).catch(() => {});
    }
  }

  getOpenWindowCountForProfileBlock(profileId: string): number {
    let count = 0;
    for (const win of this.windows) {
      if (win.isDestroyed()) continue;
      if ((this.windowProfileIdById.get(win.id) ?? DEFAULT_PROFILE_ID_BLOCK) === profileId) count += 1;
    }
    return count;
  }

  setLiveSourceUrl(url: string | null): void {
    this.liveSourceUrl = url;
  }

  /** The app's own page, for the checks of who asks and where a window may go. */
  getAppPage = (): AppPageBlock => ({ scheme: this.customScheme, liveSourceUrl: this.liveSourceUrl });

  private registerAppWindowContextBlock(
    targetWindow: BrowserWindow,
    options: { isMainWindow: boolean; profileId?: string },
  ): void {
    const sessionId = options.isMainWindow
      ? 'main-window'
      : `window-${randomUUID()}`;
    this.windowSessionIdById.set(targetWindow.id, sessionId);
    this.windowProfileIdById.set(targetWindow.id, options.profileId ?? DEFAULT_PROFILE_ID_BLOCK);
    if (options.isMainWindow) {
      this.mainWindowId = targetWindow.id;
    }
    if (this.backgroundAuthorityWindowId === null || !this.windowSessionIdById.has(this.backgroundAuthorityWindowId)) {
      this.backgroundAuthorityWindowId = targetWindow.id;
    }
    this.broadcastWindowContextChangesBlock();
  }

  private handleTrackedWindowClosedBlock(targetWindow: BrowserWindow): void {
    const closingWindowId = targetWindow.id;
    this.windows = this.windows.filter((windowRef) => windowRef !== targetWindow);
    this.windowSessionIdById.delete(closingWindowId);
    this.windowProfileIdById.delete(closingWindowId);
    if (this.mainWindowId === closingWindowId) {
      this.mainWindowId = null;
    }
    if (this.backgroundAuthorityWindowId === closingWindowId) {
      this.backgroundAuthorityWindowId = this.resolveNextBackgroundAuthorityWindowIdBlock();
    }
    this.broadcastWindowContextChangesBlock();
  }

  private resolveNextBackgroundAuthorityWindowIdBlock(): number | null {
    for (const targetWindow of this.windows) {
      if (targetWindow.isDestroyed()) continue;
      if (!this.windowSessionIdById.has(targetWindow.id)) continue;
      return targetWindow.id;
    }
    return null;
  }

  private buildWindowContextBlock(targetWindow: BrowserWindow): AppWindowContextBlock {
    const sessionId = this.windowSessionIdById.get(targetWindow.id) ?? `window-${targetWindow.id}`;
    return {
      browserWindowId: targetWindow.id,
      sessionId,
      isMainWindow: this.mainWindowId === targetWindow.id,
      isBackgroundAuthority: this.backgroundAuthorityWindowId === targetWindow.id,
    };
  }

  private broadcastWindowContextChangesBlock(): void {
    for (const targetWindow of this.windows) {
      if (targetWindow.isDestroyed()) continue;
      targetWindow.webContents.send('window:context-changed', this.buildWindowContextBlock(targetWindow));
    }
  }

  reloadAllWindows(): void {
    for (const win of this.windows) {
      if (win.isDestroyed()) continue;
      if (this.liveSourceUrl) {
        void win.loadURL(this.liveSourceUrl);
      } else {
        void this.loadWebApp(win);
      }
    }
  }

  private normalizeInAppRoute(route?: string): string | null {
    const trimmed = route?.trim();
    if (!trimmed) return null;
    const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    return normalized;
  }

  private routeWindowAfterLoad(targetWindow: BrowserWindow, route?: string): void {
    const normalizedRoute = this.normalizeInAppRoute(route);
    if (!normalizedRoute) return;
    const script = `(() => {
      const nextRoute = ${JSON.stringify(normalizedRoute)};
      if (window.location.hash !== \`#\${nextRoute}\`) {
        window.location.hash = nextRoute;
      }
    })();`;

    targetWindow.webContents.once('did-finish-load', () => {
      void targetWindow.webContents.executeJavaScript(script, true).catch(() => {});
    });
  }

  // Create a new window (used for multi-window support).
  // `profileId` selects which workspace profile the window belongs to; the
  // default profile runs on the default session, others on their own partition.
  async createWindow(route?: string, profileId?: string): Promise<BrowserWindow> {
    const resolvedProfileId = profileId ?? DEFAULT_PROFILE_ID_BLOCK;
    const profile = getProfileBlock(resolvedProfileId);
    if (!profile) throw new Error('Profile not found.');
    const partition = getProfileAppPartitionBlock(profile.id);
    if (partition) prepareProfileAppSessionBlock(partition, this.customScheme);
    const icon = createAppIconBlock();
    const preloadPath = join(app.getAppPath(), 'build', 'src', 'preload.js');
    const winState = windowStateKeeper({
      defaultWidth: DEFAULT_WINDOW_WIDTH,
      defaultHeight: DEFAULT_WINDOW_HEIGHT,
    });

    // Cascade new windows 32px down-right from the frontmost existing window
    // so they don't land exactly on top of it.
    const CASCADE_OFFSET = 32;
    const frontmost = BrowserWindow.getFocusedWindow() ?? this.windows[this.windows.length - 1];
    let spawnX = winState.x;
    let spawnY = winState.y;
    if (frontmost && !frontmost.isDestroyed()) {
      const [fx, fy] = frontmost.getPosition();
      spawnX = fx + CASCADE_OFFSET;
      spawnY = fy + CASCADE_OFFSET;
    }
    const safeBounds = resolveSafeWindowBoundsBlock(
      {
        x: spawnX,
        y: spawnY,
        width: winState.width,
        height: winState.height,
      },
      { width: DEFAULT_WINDOW_WIDTH, height: DEFAULT_WINDOW_HEIGHT },
    );

    const newWindow = new BrowserWindow({
      icon,
      show: false,
      ...safeBounds,
      autoHideMenuBar: hidesNativeMenuBarBlock(),
      ...windowChromeOptionsBlock(),
      webPreferences: {
        // Renderer talks to the main process exclusively through the
        // contextBridge API exposed in preload.ts — it never touches Node
        // directly. Keeping nodeIntegration off means a renderer-side script
        // injection (e.g. via markdown/webview) can't reach `require`,
        // `child_process`, or `process`. Do not flip this back on.
        nodeIntegration: false,
        contextIsolation: true,
        // OS-level renderer sandbox. The preload (build/src/preload.js) is a
        // single self-contained file whose only require() is `electron`, so it
        // runs under the sandbox; all privileged work stays in the main process
        // behind the contextBridge IPC. Do not add relative/Node requires to the
        // preload without a bundler, or this breaks.
        sandbox: true,
        preload: preloadPath,
        webviewTag: true,
        spellcheck: true,
        ...(partition ? { partition } : {}),
      },
    });
    winState.manage(newWindow);
    keepRoundedWindowBlock(newWindow);
    applyMacWindowButtonsBlock(newWindow);
    applyNativeMenuBarBlock(newWindow);
    attachAppContextMenuBlock(newWindow);
    setupWindowSwipeNavigation(newWindow);

    if (this.CapacitorFileConfig.backgroundColor && usesConfiguredBackgroundBlock()) {
      newWindow.setBackgroundColor(this.CapacitorFileConfig.electron.backgroundColor);
    }

    // Track window and remove on close.
    this.windows.push(newWindow);
    this.registerAppWindowContextBlock(newWindow, { isMainWindow: false, profileId: profile.id });

    // Non-default profile windows carry the profile name in the title so two
    // otherwise-identical windows stay tellable-apart in Mission Control.
    if (profile.id !== DEFAULT_PROFILE_ID_BLOCK) {
      newWindow.webContents.on('page-title-updated', (event, title) => {
        event.preventDefault();
        newWindow.setTitle(title ? `${title} — ${profile.name}` : profile.name);
      });
    }
    newWindow.on('closed', () => {
      this.handleTrackedWindowClosedBlock(newWindow);
    });

    // Security
    guardAppWindowBlock(newWindow, this.getAppPage);

    // Load the web app and show the window when ready.
    newWindow.webContents.on('dom-ready', () => {
      newWindow.show();
      if (electronIsDev) {
        newWindow.webContents.openDevTools();
      }
    });

    this.routeWindowAfterLoad(newWindow, route);
    if (this.liveSourceUrl) {
      await newWindow.loadURL(this.liveSourceUrl);
    } else {
      await this.loadWebApp(newWindow);
    }
    return newWindow;
  }

  async init(): Promise<void> {
    const icon = createAppIconBlock();
    if (process.platform === 'darwin' && !icon.isEmpty()) {
      app.dock?.setIcon(dockIconBlock(icon));
    }
    this.mainWindowState = windowStateKeeper({
      defaultWidth: DEFAULT_WINDOW_WIDTH,
      defaultHeight: DEFAULT_WINDOW_HEIGHT,
    });
    const safeMainWindowBounds = resolveSafeWindowBoundsBlock(this.mainWindowState, {
      width: DEFAULT_WINDOW_WIDTH,
      height: DEFAULT_WINDOW_HEIGHT,
    });
    // Setup preload script path and construct our main window.
    const preloadPath = join(app.getAppPath(), 'build', 'src', 'preload.js');
    const mainWindow = new BrowserWindow({
      icon,
      show: false,
      ...safeMainWindowBounds,
      autoHideMenuBar: hidesNativeMenuBarBlock(),
      ...windowChromeOptionsBlock(),
      webPreferences: {
        // See createWindow(): the renderer uses only the contextBridge API, so
        // Node integration stays off to shrink the blast radius of any
        // renderer-side script injection. Do not flip this back on.
        nodeIntegration: false,
        contextIsolation: true,
        // OS-level renderer sandbox — see createWindow() for the preload
        // constraint that keeps this working.
        sandbox: true,
        preload: preloadPath,
        webviewTag: true,
        spellcheck: true,
      },
    });
    this.mainWindowState.manage(mainWindow);
    keepRoundedWindowBlock(mainWindow);
    applyMacWindowButtonsBlock(mainWindow);
    applyNativeMenuBarBlock(mainWindow);
    this.windows = [mainWindow];
    this.registerAppWindowContextBlock(mainWindow, { isMainWindow: true });
    attachAppContextMenuBlock(mainWindow);
    setupWindowSwipeNavigation(mainWindow);

    if (this.CapacitorFileConfig.backgroundColor && usesConfiguredBackgroundBlock()) {
      mainWindow.setBackgroundColor(this.CapacitorFileConfig.electron.backgroundColor);
    }

    // If we close the main window with the splashscreen enabled we need to destroy the ref.
    mainWindow.on('closed', () => {
      this.handleTrackedWindowClosedBlock(mainWindow);
      if (this.SplashScreen?.getSplashWindow() && !this.SplashScreen.getSplashWindow().isDestroyed()) {
        this.SplashScreen.getSplashWindow().close();
      }
    });

    // When the tray icon is enabled, setup the options.
    if (this.CapacitorFileConfig.electron?.trayIconAndMenuEnabled) {
      this.TrayIcon = new Tray(icon);
      this.TrayIcon.on('double-click', () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          if (mainWindow.isVisible()) {
            mainWindow.hide();
          } else {
            mainWindow.show();
            mainWindow.focus();
          }
        }
      });
      this.TrayIcon.on('click', () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          if (mainWindow.isVisible()) {
            mainWindow.hide();
          } else {
            mainWindow.show();
            mainWindow.focus();
          }
        }
      });
      this.TrayIcon.setToolTip(displayNameBlock());
      this.TrayIcon.setContextMenu(Menu.buildFromTemplate(this.TrayMenuTemplate));
    }

    // Setup the main menu bar at the top of our window.
    if (hidesNativeMenuBarBlock()) {
      Menu.setApplicationMenu(null);
    } else {
      Menu.setApplicationMenu(Menu.buildFromTemplate(this.AppMenuBarMenuTemplate));
    }

    // If the splashscreen is enabled, show it first while the main window loads then switch it out for the main window, or just load the main window from the start.
    if (this.CapacitorFileConfig.electron?.splashScreenEnabled) {
      this.SplashScreen = new CapacitorSplashScreen({
        imageFilePath: join(
          app.getAppPath(),
          'assets',
          this.CapacitorFileConfig.electron?.splashScreenImageName ?? 'splash.png'
        ),
        windowWidth: 400,
        windowHeight: 400,
      });
      this.SplashScreen.init(this.loadMainWindow, this);
    } else {
      this.loadMainWindow(this);
    }

    // Security
    guardAppWindowBlock(mainWindow, this.getAppPage);

    // Link electron plugins into the system.
    setupCapacitorElectronPlugins();

    // When the web app is loaded we hide the splashscreen if needed and show the mainwindow.
    mainWindow.webContents.on('dom-ready', () => {
      if (this.CapacitorFileConfig.electron?.splashScreenEnabled) {
        this.SplashScreen.getSplashWindow().hide();
      }
      if (!this.CapacitorFileConfig.electron?.hideMainWindowOnLaunch) {
        mainWindow.show();
      }
      setTimeout(() => {
        if (electronIsDev) {
          mainWindow.webContents.openDevTools();
        }
        CapElectronEventEmitter.emit('CAPELECTRON_DeeplinkListenerInitialized', '');
      }, 400);
    });
  }
}

/**
 * Forward the native macOS 2-finger swipe gesture (left/right) to the
 * renderer so webviews can call goBack() / goForward().
 *
 * The 'swipe' event fires when "Swipe between pages" is enabled in
 * System Preferences → Trackpad → More Gestures (the macOS default).
 */
function setupWindowSwipeNavigation(win: BrowserWindow): void {
  if (process.platform !== 'darwin') return;
  win.on('swipe', (_event, direction: string) => {
    if (direction === 'left' || direction === 'right') {
      win.webContents.send('webview:swipe', direction);
    }
  });
}
