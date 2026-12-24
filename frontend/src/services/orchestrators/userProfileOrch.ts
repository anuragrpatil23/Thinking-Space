import { keptFileBlock } from '@/services/lego_blocks/integrations/keptFileBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import {
  USER_PROFILE_FILE_PATH_BLOCK,
  applyUserProfilePatchBlock,
  isDefaultUserProfileBlock,
  readCachedUserProfileBlock,
  sanitizeUserProfileBlock,
  shownUserProfileBlock,
  type UserProfileBlock,
  type UserProfilePatchBlock,
  writeCachedUserProfileBlock,
} from '@/services/lego_blocks/units/userProfileBlock'

function hasActiveVaultRootBlock(): boolean {
  const root = getStoredVaultRoot()?.trim()
  return !!root
}

const file = keptFileBlock(USER_PROFILE_FILE_PATH_BLOCK, raw => sanitizeUserProfileBlock(raw as Partial<UserProfileBlock>))

export async function readUserProfileOrch(): Promise<UserProfileBlock> {
  const cached = readCachedUserProfileBlock()
  if (!hasActiveVaultRootBlock()) return cached
  try {
    const fromVault = await file.load()
    if (!fromVault) {
      // Never seed the vault with a pure-default profile: on a fresh device
      // "file absent" may really mean "iCloud placeholder not detected" or a
      // transient read failure, and writing defaults would clobber the real
      // profile via vault sync. A default cache has nothing worth seeding.
      if (isDefaultUserProfileBlock(cached)) return cached
      const seeded = sanitizeUserProfileBlock({
        ...cached,
        updatedAt: new Date().toISOString(),
      }, cached)
      return writeCachedUserProfileBlock(await file.change(now => now ?? seeded))
    }
    return writeCachedUserProfileBlock(fromVault)
  } catch (error) {
    console.warn('[userProfileOrch] Failed to read vault profile, using cache:', error)
    return cached
  }
}

/**
 * Seed the profile when a vault is chosen. A vault that already has one keeps
 * it: the name this device knows is for a new vault, and choosing an existing vault
 * (another device, the web build) must not overwrite the profile it carries.
 * An unreadable profile is left alone too, since writing would replace it.
 * Nothing said (no name, symbol or lines) writes nothing: see readUserProfileOrch.
 */
export async function ensureUserProfileOrch(seed?: UserProfilePatchBlock): Promise<UserProfileBlock> {
  const cached = readCachedUserProfileBlock()
  if (!hasActiveVaultRootBlock()) {
    return writeCachedUserProfileBlock(applyUserProfilePatchBlock(cached, seed ?? {}))
  }
  let existing: UserProfileBlock | null
  try {
    existing = await file.load()
  } catch (error) {
    console.warn('[userProfileOrch] Vault profile unreadable, leaving it untouched:', error)
    return cached
  }
  if (existing) return writeCachedUserProfileBlock(existing)
  const merged = applyUserProfilePatchBlock(cached, seed ?? {})
  const nothingSaid = isDefaultUserProfileBlock(merged) && !shownUserProfileBlock(merged, null).symbol
  return writeCachedUserProfileBlock(nothingSaid ? merged : await file.change(now => now ?? merged))
}

export async function updateUserProfileOrch(patch: UserProfilePatchBlock): Promise<UserProfileBlock> {
  if (!hasActiveVaultRootBlock()) {
    return writeCachedUserProfileBlock(applyUserProfilePatchBlock(readCachedUserProfileBlock(), patch))
  }
  // Patch the vault's profile, never the cache: `readUserProfileOrch` falls
  // back to the cache when the file cannot be read (an iCloud file not yet
  // downloaded on a new device), and writing a patched cache would replace the
  // real profile, memories included, with this device's defaults.
  await file.load().catch(() => { throw new Error('Your profile is still syncing to this device. Try again in a moment.') })
  return writeCachedUserProfileBlock(await file.change(now => applyUserProfilePatchBlock(now ?? readCachedUserProfileBlock(), patch)))
}
