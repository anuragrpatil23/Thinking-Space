import { app } from 'electron';
import * as os from 'os';
import * as path from 'path';
import { readAccountFirstNameBlock } from './accountNameBlock';
import { createProfileRegistryBlock, DEFAULT_PROFILE_ID_BLOCK } from './profileRegistryCoreBlock';
import { readPersistedVaultRootBlock, writePersistedVaultRootBlock } from './vaultRootPersistenceBlock';

// Chrome-style workspace profiles: each profile is a vault root + a display
// identity (name, accent color) that opens in its own window. The default
// profile keeps the legacy single-vault behavior — its vault root stays in
// state/vault-root.json (written by the existing vault:root:setPersisted flow)
// and its window runs on Electron's default session, so existing installs
// keep their IndexedDB cache and localStorage untouched. Only non-default
// profiles get their own persist: partition.

export { DEFAULT_PROFILE_ID_BLOCK };
export type { ProfileRecordBlock } from './profileRegistryCoreBlock';

const PROFILES_RELATIVE_PATH_BLOCK = path.join('state', 'profiles.json');

// "Anurag's Space" beats "Main" as the default identity. Resolved from the
// macOS account's full name (first name), falling back to the login name,
// then to plain "Main". Cached — the exec runs at most once per app run.
let cachedDefaultProfileNameBlock: string | null = null;
function resolveDefaultProfileNameBlock(): string {
  if (cachedDefaultProfileNameBlock) return cachedDefaultProfileNameBlock;
  let firstName = readAccountFirstNameBlock() ?? '';
  if (!firstName) {
    try {
      firstName = os.userInfo().username;
    } catch {
      firstName = '';
    }
  }
  cachedDefaultProfileNameBlock = firstName ? `${firstName}'s Space` : 'Main';
  return cachedDefaultProfileNameBlock;
}

const registry = createProfileRegistryBlock({
  file: () => path.join(app.getPath('userData'), PROFILES_RELATIVE_PATH_BLOCK),
  defaultName: resolveDefaultProfileNameBlock,
  defaultRoot: readPersistedVaultRootBlock,
});

/** All profiles, default first; the default one is always there. */
export const listProfilesBlock = registry.list;
export const getProfileBlock = registry.get;
/** The vault root a profile's windows operate on. */
export const resolveProfileVaultRootBlock = registry.rootOf;
export const createProfileBlock = registry.create;
export const updateProfileBlock = registry.update;
export const deleteProfileBlock = registry.remove;

/** App-page session partition; null = Electron default session. */
export function getProfileAppPartitionBlock(profileId: string): string | null {
  return profileId === DEFAULT_PROFILE_ID_BLOCK ? null : `persist:profile-${profileId}`;
}

/** Webview (web-tab) partition — kept per profile so web logins don't bleed
 *  between profiles. Must stay in sync with the renderer's UrlDocumentBlock. */
export function getProfileWebviewPartitionBlock(profileId: string): string {
  return profileId === DEFAULT_PROFILE_ID_BLOCK
    ? 'persist:thinking-space-links'
    : `persist:thinking-space-links-${profileId}`;
}

/** Route a vault-root write to the right store: the default profile keeps the
 *  legacy vault-root.json, non-default profiles update their registry record. */
export function setProfileVaultRootBlock(profileId: string, vaultRoot: string | null): void {
  if (profileId === DEFAULT_PROFILE_ID_BLOCK) {
    writePersistedVaultRootBlock(vaultRoot);
    return;
  }
  if (!vaultRoot) throw new Error('Non-default profiles must always have a vault folder.');
  updateProfileBlock(profileId, { vaultRoot });
}
