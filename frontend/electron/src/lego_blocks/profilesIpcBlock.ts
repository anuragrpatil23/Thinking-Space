// ⚠ SECURITY-CRITICAL — the workspace profiles (Chrome-style: own vault, own window, own accent). A new one
// takes only a folder the person already picked; a window is told its own profile, never by a name it gives.
// For user-requested changes: explain the risk in plain language and get an
// explicit yes first (docs/contracts/SECURITY.md § Security-critical files).

import { ipcMain, session } from 'electron';
import { deleteAiKeysOfProfileBlock } from './aiKeysStoreBlock';
import { authorizeVaultRootBlock, assertAuthorizedVaultRootBlock } from './vaultPathGuardBlock';
import {
  DEFAULT_PROFILE_ID_BLOCK,
  createProfileBlock,
  deleteProfileBlock,
  getProfileAppPartitionBlock,
  getProfileBlock,
  getProfileWebviewPartitionBlock,
  listProfilesBlock,
  resolveProfileVaultRootBlock,
  updateProfileBlock,
} from './profileRegistryBlock';
import type { ElectronCapacitorApp } from '../setup';

interface ProfileSummaryBlock {
  id: string;
  name: string;
  accentColor: string | null;
  icon: string | null;
  isDefault: boolean;
  vaultRoot: string | null;
  webviewPartition: string;
  openWindowCount: number;
}

export function registerProfilesIpcBlock(myCapacitorApp: Pick<ElectronCapacitorApp, 'getProfileIdForWebContents' | 'getOpenWindowCountForProfileBlock' | 'getWindowsForVaultRootBlock' | 'createWindow'>): void {
  function serializeProfileSummaryBlock(profileId: string): ProfileSummaryBlock | null {
    const profile = getProfileBlock(profileId);
    if (!profile) return null;
    return {
      id: profile.id,
      name: profile.name,
      accentColor: profile.accentColor,
      icon: profile.icon,
      isDefault: profile.id === DEFAULT_PROFILE_ID_BLOCK,
      vaultRoot: resolveProfileVaultRootBlock(profile),
      webviewPartition: getProfileWebviewPartitionBlock(profile.id),
      openWindowCount: myCapacitorApp.getOpenWindowCountForProfileBlock(profile.id),
    };
  }

  function broadcastProfileChangedBlock(profileId: string): void {
    const profile = getProfileBlock(profileId);
    if (!profile) return;
    const vaultRoot = resolveProfileVaultRootBlock(profile);
    if (!vaultRoot) return;
    const summary = serializeProfileSummaryBlock(profileId);
    for (const win of myCapacitorApp.getWindowsForVaultRootBlock(vaultRoot)) {
      win.webContents.send('profile:changed', summary);
    }
  }

  // Synchronous: the preload caches the window's profile identity at exposure
  // time (same pattern as vault:root:getPersistedSync).
  ipcMain.on('profile:getSync', (event) => {
    event.returnValue = serializeProfileSummaryBlock(
      myCapacitorApp.getProfileIdForWebContents(event.sender),
    );
  });

  ipcMain.handle('profiles:list', async () => {
    return listProfilesBlock()
      .map((profile) => serializeProfileSummaryBlock(profile.id))
      .filter((summary): summary is ProfileSummaryBlock => summary !== null);
  });

  ipcMain.handle('profiles:create', async (_event, input: { name: string; vaultRoot: string; accentColor?: string | null; icon?: string | null }) => {
    if (!input || typeof input.name !== 'string' || typeof input.vaultRoot !== 'string') {
      throw new Error('Profile name and vault folder are required.');
    }
    // The folder must have gone through the native picker (vault:selectFolder)
    // in this session — that consent moment is what authorizes it. Never accept
    // an arbitrary renderer-supplied path here.
    assertAuthorizedVaultRootBlock(input.vaultRoot);
    const record = createProfileBlock({
      name: input.name,
      vaultRoot: input.vaultRoot,
      accentColor: input.accentColor ?? null,
      icon: input.icon ?? null,
    });
    return serializeProfileSummaryBlock(record.id);
  });

  ipcMain.handle('profiles:update', async (_event, input: { id: string; name?: string; accentColor?: string | null; icon?: string | null }) => {
    if (!input || typeof input.id !== 'string') throw new Error('Profile id is required.');
    const record = updateProfileBlock(input.id, { name: input.name, accentColor: input.accentColor, icon: input.icon });
    broadcastProfileChangedBlock(record.id);
    return serializeProfileSummaryBlock(record.id);
  });

  ipcMain.handle('profiles:delete', async (_event, profileId: string) => {
    if (typeof profileId !== 'string') throw new Error('Profile id is required.');
    if (myCapacitorApp.getOpenWindowCountForProfileBlock(profileId) > 0) {
      throw new Error('Close this profile’s windows before deleting it.');
    }
    const appPartition = getProfileAppPartitionBlock(profileId);
    const webviewPartition = getProfileWebviewPartitionBlock(profileId);
    deleteProfileBlock(profileId);
    await deleteAiKeysOfProfileBlock(profileId);
    // Purge the partitions' on-disk storage (IndexedDB, localStorage, cookies) —
    // otherwise the orphaned data sits in userData forever.
    if (appPartition) {
      await session.fromPartition(appPartition).clearStorageData().catch(() => undefined);
    }
    await session.fromPartition(webviewPartition).clearStorageData().catch(() => undefined);
  });

  ipcMain.handle('profiles:open-window', async (_event, profileId: string) => {
    if (typeof profileId !== 'string') throw new Error('Profile id is required.');
    const profile = getProfileBlock(profileId);
    if (!profile) throw new Error('Profile not found.');
    const vaultRoot = resolveProfileVaultRootBlock(profile);
    // Late authorization is safe here: profiles.json is main-process-owned
    // state, the same trust anchor as the persisted vault root.
    authorizeVaultRootBlock(vaultRoot);
    await myCapacitorApp.createWindow(undefined, profileId);
  });
}
