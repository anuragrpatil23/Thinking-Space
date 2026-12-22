import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import { readKeychainBlock, removeKeychainBlock, writeKeychainBlock } from '@/services/lego_blocks/units/keychainBlock'
import { getStorageItem, removeStorageItemBlock, setStorageItem, STORAGE_KEYS } from '@/services/lego_blocks/units/storageKeyBlock'

// The GitHub token where the page itself holds it: the Keychain on the iPhone and
// iPad. (In the desktop app main holds it and none of this runs; a development
// browser keeps it in its own storage, having nothing better.)
//
// Until 2026-12-22 the iPad kept it in local storage too. That copy is moved the
// first time the token is asked for, and deleted only once the Keychain gives back
// the same token. Until then it is used from where it is.

const oldCopy = () => getStorageItem(STORAGE_KEYS.githubSourceToken) || null

let moving: Promise<void> | null = null

function moveOldCopy(): Promise<void> {
  moving ??= (async () => {
    const token = oldCopy()
    if (!token) return
    await writeKeychainBlock('github-token', token)
    if (await readKeychainBlock('github-token') === token && oldCopy() === token) removeStorageItemBlock(STORAGE_KEYS.githubSourceToken)
  })().catch(() => {
    // Tried again the next time the token is asked for: the Keychain may only have been locked.
    moving = null
  })
  return moving
}

export async function readPageGithubTokenBlock(): Promise<string | null> {
  if (!isCapacitorNative()) return oldCopy()
  await moveOldCopy()
  return oldCopy() ?? await readKeychainBlock('github-token')
}

export async function savePageGithubTokenBlock(token: string): Promise<void> {
  if (!isCapacitorNative()) {
    setStorageItem(STORAGE_KEYS.githubSourceToken, token)
    return
  }
  await moveOldCopy()
  await writeKeychainBlock('github-token', token)
  if (await readKeychainBlock('github-token') !== token) throw new Error('The token could not be kept in the Keychain.')
  removeStorageItemBlock(STORAGE_KEYS.githubSourceToken)
}

export async function clearPageGithubTokenBlock(): Promise<void> {
  await moving // so a move under way cannot put the token back
  removeStorageItemBlock(STORAGE_KEYS.githubSourceToken)
  if (isCapacitorNative()) await removeKeychainBlock('github-token')
}

/** The token is still in local storage because it could not be moved. */
export const isPageGithubTokenUnmovedBlock = (): boolean => isCapacitorNative() && oldCopy() !== null
