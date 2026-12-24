// The iOS shell's own plugin (VaultWalkPlugin.swift): lists the vault in one call, and
// reads a file for a sync without holding up the other plugin calls.

import type { VaultEntry } from '@/services/lego_blocks/integrations/fsBlock'
import { EXCLUDED_DIRS } from '@/services/lego_blocks/units/vaultConstantsBlock'
import { getSyncExcludedPathPrefixes, getSyncSkippedPathPrefixesBlock, isPathSyncExcluded } from '@/services/lego_blocks/units/vaultSyncExclusionsBlock'

// Lazily-registered handle for the native tree walker (VaultWalkPlugin in the
// iOS shell). One bridge call returns the whole vault listing; see walkVault.
interface VaultWalkNativeFileBlock {
  path: string
  size: number
  mtime: number
  ctime: number
}
interface VaultWalkPluginBlock {
  walk(options: {
    root: string
    extensions: string[]
    excludedDirNames: string[]
    excludedPrefixes: string[]
  }): Promise<{ files: VaultWalkNativeFileBlock[] }>
  read(options: { root: string; path: string }): Promise<{ data: string }>
}
// IMPORTANT: the Capacitor plugin proxy treats EVERY property access as a
// native method — including `.then`. Resolving a Promise directly with the
// proxy makes promise-adoption probe `.then()` → a native call named "then"
// → '"VaultWalk.then()" is not implemented'. Always keep the proxy wrapped
// in a holder object so it never becomes a thenable resolution value.
let _vaultWalkPluginPromise: Promise<{ plugin: VaultWalkPluginBlock } | null> | null = null

function vaultWalkPluginBlock(): Promise<{ plugin: VaultWalkPluginBlock } | null> {
  if (!_vaultWalkPluginPromise) {
    _vaultWalkPluginPromise = import('@capacitor/core')
      .then(({ registerPlugin }) => ({ plugin: registerPlugin<VaultWalkPluginBlock>('VaultWalk') }))
      .catch(() => null)
  }
  return _vaultWalkPluginPromise
}

export async function walkVaultNativeBlock(
  vaultRoot: string,
  extensions: string[],
): Promise<VaultEntry[] | null> {
  const plugin = (await vaultWalkPluginBlock())?.plugin
  if (!plugin) return null

  const result = await plugin.walk({
    root: vaultRoot,
    extensions,
    excludedDirNames: [...EXCLUDED_DIRS],
    excludedPrefixes: getSyncSkippedPathPrefixesBlock(),
  })
  if (!Array.isArray(result?.files)) return null
  // Native returns epoch SECONDS already (unlike Capacitor Filesystem's ms).
  const excluded = getSyncExcludedPathPrefixes()
  return result.files.filter(f => !isPathSyncExcluded(f.path, excluded)).map(f => ({
    path: f.path,
    size: f.size,
    mtime: f.mtime,
    ctime: f.ctime || f.mtime,
  }))
}

/** Reads the plugin has not answered yet. Each holds one of its few places until the file has come. */
const reading = new Map<string, Promise<string>>()

/** One read of a file at a time: asked for again at every sync, a file that never comes would take all the places. */
function readOnce(plugin: VaultWalkPluginBlock, root: string, path: string): Promise<string> {
  const key = `${root}\n${path}`
  const before = reading.get(key)
  if (before) return before
  const read = plugin.read({ root, path }).then(({ data }) => data).finally(() => { reading.delete(key) })
  reading.set(key, read)
  return read
}

/**
 * One file's text, or null when the installed shell is older than this bundle.
 * Capacitor runs all plugin calls one after another, and `Filesystem.readFile` holds that
 * line until the file is there: a file iCloud has yet to download then keeps every save
 * and every walk waiting. This one is read beside the line.
 */
export async function readVaultFileNativeBlock(root: string, path: string): Promise<string | null> {
  const plugin = (await vaultWalkPluginBlock())?.plugin
  if (!plugin) return null
  try {
    return await readOnce(plugin, root, path)
  } catch (err) {
    if ((err as { code?: string } | null)?.code === 'UNIMPLEMENTED') return null
    throw err
  }
}
