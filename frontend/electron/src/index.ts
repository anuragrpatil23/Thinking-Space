// ⚠ SECURITY-CRITICAL — the start of the app, and the list of everything a page may ask of it. The guard that
// answers only the app's own page goes in front before the first channel is registered; the handlers are in
// the *IpcBlock file of their area, and each receives untrusted renderer input: vault-scoped handlers go
// through vaultPathGuardBlock, network handlers through host allowlists / the SSRF guard (publicFetchUrlBlock).
// For user-requested changes to those guards: explain the risk in plain
// language and get an explicit yes first (docs/contracts/SECURITY.md § Security-critical files).

// First: it pins the data folder and the Keychain name before anything can use them.
import './lego_blocks/appIdentityPinBlock';
import { displayNameBlock } from './lego_blocks/appIdentityBlock';
import { appMenuBarTemplateBlock, configureDockMenuBlock } from './lego_blocks/appMenusBlock';
import type { CapacitorElectronConfig } from '@capacitor-community/electron';
import { getCapacitorElectronConfig, setupElectronDeepLinking } from '@capacitor-community/electron';
import type { MenuItemConstructorOptions } from 'electron';
import { app, BrowserWindow, dialog, ipcMain, MenuItem, session } from 'electron';
import { registerPagePrintIpcBlock } from './lego_blocks/pagePrintIpcBlock';
import { assertPublicFetchUrlBlock } from './lego_blocks/publicFetchUrlBlock';
import { guardIpcForAppPageBlock } from './lego_blocks/appPageOnlyIpcBlock';
import electronIsDev from 'electron-is-dev';
import unhandled from 'electron-unhandled';
import { autoUpdater } from 'electron-updater';
import * as fs from 'fs';
import * as path from 'path';

import { ElectronCapacitorApp } from './setup';
import { setupReloadWatcher } from './lego_blocks/reloadWatcherBlock';
import { setupContentSecurityPolicy } from './lego_blocks/contentPolicyBlock';
import { setupWebviewSessionPermissions } from './lego_blocks/webviewRulesBlock';
import { registerAiKeysIpcBlock } from './lego_blocks/aiKeysIpcBlock';
import { initializeCodexProfileBlock } from './lego_blocks/codexProfileBlock';
import { registerTabServicesIpcBlock } from './lego_blocks/tabServicesIpcBlock';
import { registerEnginesIpcBlock } from './lego_blocks/enginesIpcBlock';
import { registerSettingsQueueIpcBlock } from './lego_blocks/settingsQueueIpcBlock';
import { registerVaultWritePrefsIpcBlock } from './lego_blocks/vaultWritePrefsIpcBlock';
import { installReaderPagesBlock } from './lego_blocks/readerPagesBlock';
import { readGithubTokenBlock } from './lego_blocks/githubTokenStoreBlock';
import { registerGithubThreadsIpcBlock } from './lego_blocks/githubThreadsIpcBlock';
import { registerClaudeSessionsIpcBlock } from './lego_blocks/claudeSessionsIpcBlock';
import { disposeAiPlanUsageBlock } from './lego_blocks/aiPlanUsageBlock';
import { VAULT_HTML_PAGE_PARTITION_BLOCK, setupVaultHtmlPageSessionBlock } from './lego_blocks/vaultHtmlPageBlock';
import { authorizeVaultRootBlock } from './lego_blocks/vaultPathGuardBlock';
import { listProfilesBlock, resolveProfileVaultRootBlock } from './lego_blocks/profileRegistryBlock';
import { readPersistedOpensourceAiBaseUrlBlock } from './lego_blocks/opensourceAiBaseUrlPersistenceBlock';
import { setupRegionFormatBlock } from './lego_blocks/regionFormatPersistenceBlock';
import { readSourceConfigBlock } from './lego_blocks/sourceConfigBlock';
import { startViteServerBlock, stopViteServerBlock } from './lego_blocks/viteServerBlock';
import { installAtStartBlock } from './lego_blocks/startInstallsBlock';
import { registerSystemIpcBlock } from './lego_blocks/systemIpcBlock';
import { registerThisMacIpcBlock } from './lego_blocks/thisMacIpcBlock';
import { registerVaultFilesIpcBlock } from './lego_blocks/vaultFilesIpcBlock';
import { registerVaultFolderIpcBlock } from './lego_blocks/vaultFolderIpcBlock';
import { registerExternalFilesIpcBlock } from './lego_blocks/externalFilesIpcBlock';
import { linkedCodeReposBlock, registerLinkedFoldersIpcBlock } from './lego_blocks/linkedFoldersIpcBlock';
import { registerGithubSourceIpcBlock } from './lego_blocks/githubSourceIpcBlock';
import { registerSchedulesIpcBlock } from './lego_blocks/schedulesIpcBlock';
import { registerSourceIpcBlock } from './lego_blocks/sourceIpcBlock';
import { registerNativeAiSessionsIpcBlock } from './lego_blocks/nativeAiSessionsIpcBlock';
import { registerProfilesIpcBlock } from './lego_blocks/profilesIpcBlock';
import { registerWindowsIpcBlock } from './lego_blocks/windowsIpcBlock';
import { registerCapabilitiesIpcBlock } from './lego_blocks/capabilitiesIpcBlock';
import { registerNetworkIpcBlock } from './lego_blocks/networkIpcBlock';
import { registerAiPlanUsageIpcBlock } from './lego_blocks/aiPlanUsageIpcBlock';
import { registerIntelligenceIpcBlock } from './lego_blocks/intelligenceIpcBlock';
import { clearGpuCacheIfAskedBlock, registerAppIpcBlock } from './lego_blocks/appIpcBlock';
import { flushBeforeQuitBlock } from './lego_blocks/flushBeforeQuitBlock';
import { registerSystemWidevineCdmBlock } from './lego_blocks/widevineBlock';
import { forgetNativeAiRootsBlock } from './lego_blocks/nativeAiSessionsBlock';
import { startHeartbeatBlock, stopHeartbeatBlock } from './lego_blocks/heartbeatBlock';
import { startProblemsBlock } from './lego_blocks/problemsBlock';
import { notifyIfOfficialReleaseAheadBlock } from './lego_blocks/localBuildUpdateNoticeBlock';

// Graceful handling of unhandled errors.
unhandled();
initializeCodexProfileBlock();

// Define our menu templates (these are optional)
const trayMenuTemplate: (MenuItemConstructorOptions | MenuItem)[] = [new MenuItem({ label: `Quit ${displayNameBlock()}`, role: 'quit' })];
const appMenuBarMenuTemplate = appMenuBarTemplateBlock(() => { void myCapacitorApp.createWindow(); });

// One-shot userData migration: when the app was renamed from `long-term-memory`
// to `thinking-space`, Electron's derived userData dir shifted. If the new
// location doesn't exist yet but the legacy one does, move it so users keep
// their vault-root, source-config, secure-storage, window-state, etc.
(function migrateLegacyUserDataDir() {
  try {
    const newDir = app.getPath('userData');
    if (fs.existsSync(newDir)) return;
    const legacyDir = path.join(path.dirname(newDir), 'long-term-memory');
    if (!fs.existsSync(legacyDir)) return;
    fs.renameSync(legacyDir, newDir);
    console.log(`[migration] moved ${legacyDir} -> ${newDir}`);
  } catch (err) {
    console.error('[migration] userData rename failed:', err);
  }
})();

// Enable 2-finger trackpad swipe-to-navigate in webviews (same as Chrome/Safari).
// Must be set before app.whenReady(). The React app is unaffected because
// index.css already sets overscroll-behavior: none on html/body/#root.
app.commandLine.appendSwitch('enable-features', 'OverscrollHistoryNavigation');
setupRegionFormatBlock();
registerSystemWidevineCdmBlock();

const capacitorFileConfig: CapacitorElectronConfig = getCapacitorElectronConfig();

const myCapacitorApp = new ElectronCapacitorApp(capacitorFileConfig, trayMenuTemplate, appMenuBarMenuTemplate);

// Before the first handler: each one answers only the app's own page (appPageOnlyIpcBlock.ts)
guardIpcForAppPageBlock(ipcMain, myCapacitorApp.getAppPage);

const hasSingleInstanceLock = app.requestSingleInstanceLock();

if (!hasSingleInstanceLock) {
  app.quit();
} else {
  startProblemsBlock(myCapacitorApp.getAppPage);
  app.on('second-instance', () => {
    const existingWindow = BrowserWindow.getAllWindows().find(win => !win.isDestroyed() && myCapacitorApp.isAppWindow(win));
    if (!existingWindow) return;
    if (existingWindow.isMinimized()) existingWindow.restore();
    if (!existingWindow.isVisible()) existingWindow.show();
    existingWindow.focus();
  });
}

// Files handed over by macOS (`open -a "Thinking Space" note.md`, Finder). The
// event can arrive before the first window exists, so paths queue until init.
const pendingExternalFiles: string[] = [];
let externalFileOpenReady = false;

function openExternalFile(filePath: string): void {
  void myCapacitorApp.openExternalFileBlock(filePath)
    .then((opened) => {
      if (!opened) console.warn('[open-file] not a vault file or a markdown file:', filePath);
    })
    .catch((err) => { console.warn('[open-file] failed:', err); });
}

app.on('open-file', (event, filePath) => {
  event.preventDefault();
  if (!externalFileOpenReady) {
    pendingExternalFiles.push(filePath);
    return;
  }
  openExternalFile(filePath);
});

// If deeplinking is enabled then we will set it up here.
if (capacitorFileConfig.electron?.deepLinkingEnabled) {
  setupElectronDeepLinking(myCapacitorApp, {
    customProtocol: capacitorFileConfig.electron.deepLinkingCustomProtocol ?? 'mycapacitorapp',
  });
}

// If we are in Dev mode, use the file watcher components.
if (electronIsDev) {
  setupReloadWatcher(myCapacitorApp);
}

// The reader's in-app browser only: ads blocked, human checks noticed (readerPagesBlock.ts)
installReaderPagesBlock();

if (hasSingleInstanceLock) {
  (async () => {
    try {
      // Wait for electron app to be ready.
      await app.whenReady();
      await clearGpuCacheIfAskedBlock();
      // Security - Set Content-Security-Policy based on whether or not we are in dev mode.
      setupContentSecurityPolicy(
        myCapacitorApp.getCustomURLScheme(),
        readPersistedOpensourceAiBaseUrlBlock(),
      );
      setupWebviewSessionPermissions();
      setupVaultHtmlPageSessionBlock(
        myCapacitorApp.getCustomURLScheme(),
        session.fromPartition(VAULT_HTML_PAGE_PARTITION_BLOCK),
      );
      // Authorize every workspace profile's vault root at boot. profiles.json
      // is main-owned state — the same trust anchor as the persisted root, so
      // this widens nothing: a renderer still can't get an arbitrary path in.
      for (const profileRecord of listProfilesBlock()) {
        authorizeVaultRootBlock(resolveProfileVaultRootBlock(profileRecord));
      }
      // Apply live-source mode if configured.
      const sourceConfig = readSourceConfigBlock();
      if (sourceConfig.mode === 'live-source' && sourceConfig.sourcePath) {
        try {
          await startViteServerBlock(sourceConfig.sourcePath, sourceConfig.vitePort);
          myCapacitorApp.setLiveSourceUrl(`http://127.0.0.1:${sourceConfig.vitePort}`);
        } catch (err) {
          console.error('[live-source] Failed to start Vite server:', err);
          // Fall back to locked mode — don't block startup
        }
      }
      // Heartbeat file so external tools can detect when the app is alive
      // (touches ~/.thinking-space-alive every minute).
      startHeartbeatBlock();
      // Initialize our app, build windows, and load content.
      await myCapacitorApp.init();
      configureDockMenuBlock(() => { void myCapacitorApp.createWindow(); });
      externalFileOpenReady = true;
      for (const filePath of pendingExternalFiles.splice(0)) openExternalFile(filePath);
      // After the window, not before it: nothing in the page waits for it.
      await installAtStartBlock();
      // Check for updates if we are in a packaged app (skip in dev or if no valid publish config).
      // Local/self-built apps (checkpoint-ship.sh, fork builds) carry a `local-build` marker in
      // Resources — never auto-update those, or the official release would silently overwrite
      // the user's custom build.
      const isLocalBuild = fs.existsSync(path.join(process.resourcesPath, 'local-build'));
      if (!electronIsDev && !isLocalBuild) {
        autoUpdater.checkForUpdatesAndNotify().catch(() => {
          // Silently ignore update check failures (e.g. no releases published yet)
        });
      } else if (isLocalBuild) {
        // Custom builds still deserve to KNOW a new official release exists —
        // their upgrade path is fork-merge + rebuild, not the DMG.
        void notifyIfOfficialReleaseAheadBlock().catch(() => undefined);
      }
    } catch (error) {
      console.error('[electron] Failed to start Thinking Space:', error);
      const detail = error instanceof Error
        ? `${error.message}${error.stack ? `\n\n${error.stack}` : ''}`
        : String(error);
      try {
        dialog.showErrorBox(`${displayNameBlock()} failed to start`, detail);
      } catch {
        // Best-effort only; if dialog setup fails, we still exit with a non-zero code.
      }
      app.exit(1);
    }
  })();
}

app.on('will-quit', () => { disposeAiPlanUsageBlock(); });
app.on('will-quit', () => {
  stopViteServerBlock();
  stopHeartbeatBlock();
});

// Handle when all of our windows are close (platforms have their own expectations).
app.on('window-all-closed', function () {
  // On OS X it is common for applications and their menu bar
  // to stay active until the user quits explicitly with Cmd + Q
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// When the dock icon is clicked.
app.on('activate', async function () {
  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (myCapacitorApp.getWindowCount() === 0) {
    await myCapacitorApp.createWindow();
  }
});

// ── What a page may ask (docs/contracts/SECURITY.md) ──
// Every channel of the app is registered here, after guardIpcForAppPageBlock above. A new one goes in the
// file of its area, not in this one (docs/workflows/add-ipc-channel.md).

// The app and its windows
registerWindowsIpcBlock(myCapacitorApp);
registerProfilesIpcBlock(myCapacitorApp);
registerAiPlanUsageIpcBlock();
registerAppIpcBlock();
registerSystemIpcBlock();
registerThisMacIpcBlock();
registerSchedulesIpcBlock();
registerSourceIpcBlock(myCapacitorApp);
registerCapabilitiesIpcBlock();

// Folders and repos outside the vault
registerLinkedFoldersIpcBlock(myCapacitorApp);
// Settings changed by an agent on this Mac (`thinkspc settings`), handed to the page
registerSettingsQueueIpcBlock({
  isAppWindow: window => myCapacitorApp.isAppWindow(window),
  profileIdOf: contents => myCapacitorApp.getProfileIdForWebContents(contents),
  onFilesChanged: forgetNativeAiRootsBlock,
});
// Engines: the main-process part of a personal tab, built into this copy of the app
registerEnginesIpcBlock({
  isAppWindow: window => myCapacitorApp.isAppWindow(window),
  codeFolders: linkedCodeReposBlock,
  githubToken: readGithubTokenBlock,
});
// The person's own `threads` repository: a few fixed actions on its issues, with the saved GitHub token
const githubThreads = registerGithubThreadsIpcBlock(readGithubTokenBlock);
registerGithubSourceIpcBlock(githubThreads);
// Claude Code sessions on this Mac: which are open, going to one in iTerm, and the pictures one showed
registerClaudeSessionsIpcBlock();
// A personal tab's secrets, documents, mail and files
registerTabServicesIpcBlock({ scheme: myCapacitorApp.getCustomURLScheme(), appDir: path.join(app.getAppPath(), 'app'), assertPublicFetchUrl: assertPublicFetchUrlBlock });

// The vault
registerVaultFolderIpcBlock(myCapacitorApp);
registerVaultWritePrefsIpcBlock();
registerIntelligenceIpcBlock();
registerVaultFilesIpcBlock(myCapacitorApp);
flushBeforeQuitBlock();

// The network, files handed over by macOS, transcripts, and the AI keys
registerNetworkIpcBlock();
registerPagePrintIpcBlock(assertPublicFetchUrlBlock);
registerExternalFilesIpcBlock(myCapacitorApp);
registerNativeAiSessionsIpcBlock(myCapacitorApp);
registerAiKeysIpcBlock((sender) => myCapacitorApp.getProfileIdForWebContents(sender));
