import { ipcMain } from 'electron';
import { assertAuthorizedVaultRootBlock, isAuthorizedVaultRootBlock } from './vaultPathGuardBlock';
import { resolveWriteAiActivityEnabledBlock, resolveWriteAiRawEnabledBlock, writeVaultWritePrefForVaultBlock } from './vaultWritePrefsPersistenceBlock';

// Async getters — the settings UI reads these on mount, not on the critical
// startup path, so no need for the sync-preload dance the vault-root uses.
// Prefs are keyed per vault root (one vault per profile), so each profile's
// toggle only governs its own vault. `aiRaw` runs a one-time per-vault
// migration (existing harvested-raw dir → keep harvesting); the AI-derived
// digests mirror is strictly opt-in with no migration. Setters validate the
// vault root against the main-anchored authorization set like every other
// vault-scoped handler.
export function registerVaultWritePrefsIpcBlock(): void {
  ipcMain.handle('vaultWrites:aiRaw:getPersisted', async (_event, vaultRoot?: string) => {
    if (typeof vaultRoot !== 'string' || !isAuthorizedVaultRootBlock(vaultRoot)) return false;
    return resolveWriteAiRawEnabledBlock(vaultRoot);
  });

  ipcMain.handle('vaultWrites:aiRaw:setPersisted', async (_event, enabled: boolean, vaultRoot?: string) => {
    if (typeof enabled !== 'boolean') {
      throw new Error('vaultWrites:aiRaw:setPersisted requires a boolean.');
    }
    if (typeof vaultRoot !== 'string' || vaultRoot.trim().length === 0) {
      throw new Error('vaultWrites:aiRaw:setPersisted requires a vault root.');
    }
    assertAuthorizedVaultRootBlock(vaultRoot);
    writeVaultWritePrefForVaultBlock(vaultRoot, { writeAiRaw: enabled });
  });

  ipcMain.handle('vaultWrites:aiActivity:getPersisted', async (_event, vaultRoot?: string) => {
    if (typeof vaultRoot !== 'string' || !isAuthorizedVaultRootBlock(vaultRoot)) return false;
    return resolveWriteAiActivityEnabledBlock(vaultRoot);
  });

  ipcMain.handle('vaultWrites:aiActivity:setPersisted', async (_event, enabled: boolean, vaultRoot?: string) => {
    if (typeof enabled !== 'boolean') {
      throw new Error('vaultWrites:aiActivity:setPersisted requires a boolean.');
    }
    if (typeof vaultRoot !== 'string' || vaultRoot.trim().length === 0) {
      throw new Error('vaultWrites:aiActivity:setPersisted requires a vault root.');
    }
    assertAuthorizedVaultRootBlock(vaultRoot);
    writeVaultWritePrefForVaultBlock(vaultRoot, { writeAiActivity: enabled });
  });
}
