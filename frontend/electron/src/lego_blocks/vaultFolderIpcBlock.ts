// ⚠ SECURITY-CRITICAL — which folder is a window's vault, and watching it. A folder is trusted only after
// the person picked or confirmed it in a dialog main shows; naming one here never makes it trusted.
// For user-requested changes: explain the risk in plain language and get an
// explicit yes first (docs/contracts/SECURITY.md § Security-critical files).

import { BrowserWindow, dialog, ipcMain } from 'electron';
import * as path from 'path';
import { promoteAiUsageToVaultBlock } from './aiUsageVaultMirrorBlock';
import { readPersistedVaultRootBlock } from './vaultRootPersistenceBlock';
import { authorizeVaultRootBlock, isAuthorizedVaultRootBlock, assertAuthorizedVaultRootBlock } from './vaultPathGuardBlock';
import { getProfileBlock, resolveProfileVaultRootBlock, setProfileVaultRootBlock } from './profileRegistryBlock';
import { resolveWriteAiRawEnabledBlock, migrateAiRawIntoAiActivityBlock } from './vaultWritePrefsPersistenceBlock';
import { startVaultWatcherBlock, stopVaultWatcherBlock } from './vaultWatcherBlock';
import { harvestAppleScreenTimeBlock } from './appleScreenTimeDumperBlock';
import type { ElectronCapacitorApp } from '../setup';

export function registerVaultFolderIpcBlock(myCapacitorApp: Pick<ElectronCapacitorApp, 'getMainWindow' | 'getProfileIdForWebContents' | 'getWindowsForVaultRootBlock'>): void {
  // -- Vault folder picker --
  ipcMain.handle('vault:selectFolder', async () => {
    const result = await dialog.showOpenDialog(myCapacitorApp.getMainWindow(), {
      properties: ['openDirectory'],
      title: 'Select your Obsidian vault folder',
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    // User picked this folder in a native dialog — that's the consent moment;
    // authorize it so vault IPC works before the renderer persists it.
    authorizeVaultRootBlock(result.filePaths[0]);
    return result.filePaths[0];
  });

  // -- Persisted vault root (main-process storage) --
  // Answered per-window: each window belongs to a workspace profile, and its
  // renderer boots against that profile's vault root. The default profile keeps
  // reading the legacy vault-root.json, so single-profile installs see no change.
  ipcMain.on('vault:root:getPersistedSync', (event) => {
    const profileId = myCapacitorApp.getProfileIdForWebContents(event.sender);
    const profile = getProfileBlock(profileId);
    event.returnValue = profile ? resolveProfileVaultRootBlock(profile) : readPersistedVaultRootBlock();
  });

  ipcMain.handle('vault:root:setPersisted', async (event, vaultRoot: string | null) => {
    if (vaultRoot !== null && typeof vaultRoot !== 'string') {
      throw new Error('Persisted vault root must be a string or null.');
    }
    const profileId = myCapacitorApp.getProfileIdForWebContents(event.sender);
    // The renderer is untrusted: naming a path here must never be what authorizes
    // it (that would hand a compromised renderer the whole disk through `/`).
    //   - null clears the stored root.
    //   - A value that is not an absolute path is a renderer-side marker
    //     (a browser folder, a Capacitor picker result). It is stored and never
    //     authorized: no vault IPC may run against it.
    //   - An absolute path is stored only if it already came through a main-side
    //     flow (the native picker this session, the persisted root, a profile).
    //   - The one other case is an old install whose root only ever lived in
    //     localStorage. The user confirms that folder in a native dialog, which
    //     is the same consent moment as the picker.
    const trimmed = typeof vaultRoot === 'string' ? vaultRoot.trim() : '';
    if (!trimmed) {
      setProfileVaultRootBlock(profileId, null);
      return;
    }
    if (!path.isAbsolute(trimmed)) {
      setProfileVaultRootBlock(profileId, trimmed);
      return;
    }
    if (!isAuthorizedVaultRootBlock(trimmed)) {
      const window = BrowserWindow.fromWebContents(event.sender) ?? myCapacitorApp.getMainWindow();
      const choice = await dialog.showMessageBox(window, {
        type: 'question',
        buttons: ['Use This Folder', 'Cancel'],
        defaultId: 1,
        cancelId: 1,
        message: 'Use this folder as your vault?',
        detail: `${path.resolve(trimmed)}\n\nThinking Space will be able to read and change the files in this folder.`,
      });
      if (choice.response !== 0) throw new Error('Vault folder was not confirmed.');
      authorizeVaultRootBlock(trimmed);
    }
    setProfileVaultRootBlock(profileId, trimmed);
  });

  ipcMain.handle('vault:watch:start', async (_event, vaultRoot: string) => {
    try {
      assertAuthorizedVaultRootBlock(vaultRoot);
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
    // Fold legacy `ai-raw/` / `ai_raw/` harvested-raw dirs into the unified
    // `ai-activity/raw/` tree before any code reads or writes it — idempotent,
    // silent on failure.
    migrateAiRawIntoAiActivityBlock(vaultRoot);
    // App-launch trigger for the Apple Screen Time mirror — the renderer
    // starts the vault watcher once on boot, so this is the natural place to
    // top up the per-day JSONLs without waiting for the AI Activity panel to
    // open. Fire-and-forget; FDA denial / unavailability is harmless.
    // Gated by the vault-write-prefs `writeAiRaw` flag (opt-in for new users,
    // auto-migrated to on for vaults that already hold harvested raw signals).
    if (resolveWriteAiRawEnabledBlock(vaultRoot)) {
      void harvestAppleScreenTimeBlock(vaultRoot).catch(() => undefined);
    }
    // Copy this machine's AI usage capture — per-session snapshots and the
    // usage-over-time log — out of `~/.thinking-space` and into the vault. Opening
    // a vault is the right moment: it is the first point at which there is
    // somewhere to copy *to*, and the local copies are on a clock (30 days for
    // snapshots, a year for the log) against a curve that cannot be rebuilt after
    // the fact.
    //
    // Deliberately its own statement rather than a passenger on the branch above.
    // It shares that branch's opt-in but nothing else, and the block re-checks the
    // flag itself — so whatever happens to the harvest beside it, this keeps
    // standing on its own.
    try {
      const promoted = promoteAiUsageToVaultBlock(vaultRoot);
      if (promoted > 0) console.log(`[ai-usage] mirrored ${promoted} file(s) into the vault`);
    } catch {
      // Never let a mirror failure stop the watcher from starting.
    }
    return startVaultWatcherBlock(vaultRoot, {
      onEvent: (root, event) => {
        // Route only to windows whose profile owns this vault — with multiple
        // profiles open, broadcasting would leak profile A's file events into
        // profile B's renderer and trigger spurious resyncs there.
        for (const win of myCapacitorApp.getWindowsForVaultRootBlock(root)) {
          win.webContents.send('vault:watch:event', event);
        }
      },
    });
  });

  ipcMain.handle('vault:watch:stop', async (_event, vaultRoot: string) => {
    try {
      assertAuthorizedVaultRootBlock(vaultRoot);
    } catch {
      return { ok: true };
    }
    return stopVaultWatcherBlock(vaultRoot);
  });
}
