// The iOS shell's own plugin (VaultWalkPlugin.swift): every look at the vault and every change of it on the iPhone
// and iPad. It answers only for the folder the person chose. Not Capacitor's Filesystem plugin, which takes any path.

import type { VaultEntry } from '@/services/lego_blocks/integrations/fsBlock'
import { VaultFileChangedError } from '@/services/lego_blocks/units/vaultFileChangedBlock'
import { EXCLUDED_DIRS } from '@/services/lego_blocks/units/vaultConstantsBlock'
import { getSyncExcludedPathPrefixes, getSyncSkippedPathPrefixesBlock, isPathSyncExcluded } from '@/services/lego_blocks/units/vaultSyncExclusionsBlock'

// Lazily-registered handle for VaultWalkPlugin in the iOS shell. One bridge call returns the whole vault's listing.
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
  read(options: { root: string; path: string; forSync?: boolean; bytes?: boolean }): Promise<{ data: string }>
  list(options: { root: string; path: string }): Promise<{ entries: VaultNativeEntryBlock[] }>
  stat(options: { root: string; path: string }): Promise<VaultNativeEntryBlock>
  isThere(options: { root: string; path: string }): Promise<{ isThere: boolean }>
  mkdir(options: { root: string; path: string }): Promise<void>
  remove(options: { root: string; path: string }): Promise<void>
  address(options: { root: string; path: string }): Promise<{ url: string }>
  versions(options: { root: string; path: string }): Promise<{ versions: { text: string; device: string; at: number }[] }>
  settleVersions(options: { root: string; path: string; texts: string[] }): Promise<{ left: number }>
  move(options: { root: string; path: string; newPath: string }): Promise<void>
  copy(options: { root: string; path: string; newPath: string }): Promise<void>
  trash(options: { root: string; path: string }): Promise<{ trashedAt: string | null }>
  untrash(options: { root: string; path: string; trashedAt: string }): Promise<void>
  write(options: { root: string; path: string; data: string; bytes: boolean; expected?: string; mustBeNew: boolean }): Promise<void>
  leftovers(options: { root: string; excludedDirNames: string[] }): Promise<{ files: VaultLeftoverBlock[] }>
}
/** A file or folder as the shell lists it. Times in seconds. */
export interface VaultNativeEntryBlock {
  name: string
  isFolder: boolean
  size: number
  mtime: number
  ctime: number
}
/** A text that stands whole beside the name it was for, with nothing under that name. */
export interface VaultLeftoverBlock {
  temp: string
  target: string
  /** When it was written, in ms. */
  at: number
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
): Promise<VaultEntry[]> {
  const plugin = (await vaultWalkPluginBlock())?.plugin
  if (!plugin) throw new Error('This works in the app on the iPhone and iPad.')

  const result = await plugin.walk({
    root: vaultRoot,
    extensions,
    excludedDirNames: [...EXCLUDED_DIRS],
    excludedPrefixes: getSyncSkippedPathPrefixesBlock(),
  })
  // Native returns epoch SECONDS already (unlike Capacitor Filesystem's ms).
  const excluded = getSyncExcludedPathPrefixes()
  return result.files.filter(f => !isPathSyncExcluded(f.path, excluded)).map(f => ({
    path: f.path,
    size: f.size,
    mtime: f.mtime,
    ctime: f.ctime || f.mtime,
  }))
}

/**
 * Move, copy, trash and put back, through the shell's file coordination (VaultWalkPlugin.swift): iCloud and
 * other apps know of the change, and nothing is ever replaced. Each may wait until iCloud has brought the
 * file, beside the line of the other plugin calls. The words of a refusal are the person's to read.
 */
export async function changeVaultFileNativeBlock<K extends 'move' | 'copy' | 'trash' | 'untrash'>(
  what: K,
  options: Parameters<VaultWalkPluginBlock[K]>[0],
): Promise<Awaited<ReturnType<VaultWalkPluginBlock[K]>>> {
  const plugin = (await vaultWalkPluginBlock())?.plugin
  if (!plugin) throw new Error('This works in the app on the iPhone and iPad.')
  try {
    return await (plugin[what] as (given: typeof options) => Promise<never>)(options)
  } catch (error) {
    const { code, message } = (error ?? {}) as { code?: string; message?: string }
    if (code === 'EXISTS') throw new Error('Something with that name is there already.')
    throw new Error(message || 'The file could not be changed.')
  }
}

/** Any other question to the shell about the folder the person chose. Its refusals say in `code` what is wrong: NOT_THERE, NO_FOLDER. */
export async function askVaultNativeBlock<K extends 'list' | 'stat' | 'isThere' | 'mkdir' | 'remove' | 'address' | 'versions' | 'settleVersions'>(
  what: K,
  options: Parameters<VaultWalkPluginBlock[K]>[0],
): Promise<Awaited<ReturnType<VaultWalkPluginBlock[K]>>> {
  const plugin = (await vaultWalkPluginBlock())?.plugin
  if (!plugin) throw new Error('This works in the app on the iPhone and iPad.')
  return await (plugin[what] as (given: typeof options) => Promise<never>)(options)
}

/** What was asked last of each file, while it runs. */
const changing = new Map<string, Promise<unknown>>()

/** One change of a file after the other, in the order they were asked for: the shell does several at a time. */
export function inOrderBlock<T>(root: string, path: string, change: () => Promise<T>): Promise<T> {
  const key = `${root}\n${path}`
  const before = changing.get(key)
  const now = before ? before.then(change, change) : change()
  const end = now.then(() => undefined, () => undefined).then(() => {
    // A read that began before this change may still give the text from before it: nobody joins that one now.
    for (const way of [true, false]) reading.delete(readKey(root, path, way))
    if (changing.get(key) === end) changing.delete(key)
  })
  changing.set(key, end)
  return now
}

/**
 * The one way a file of the vault is written on the phone (VaultFileWrite.swift): in one step, inside file
 * coordination, and only over what `expected` says. An app without it writes nothing: the Filesystem plugin's
 * rename removes the old file before it moves the new one in, so there is no second way to fall back on.
 */
export async function writeVaultFileNativeBlock(root: string, path: string, data: string, { bytes = false, expected }: {
  /** `data` and `expected` are base64. */
  bytes?: boolean
  expected?: string | null
} = {}): Promise<void> {
  const plugin = (await vaultWalkPluginBlock())?.plugin
  if (!plugin) throw new Error('This works in the app on the iPhone and iPad.')
  try {
    await plugin.write({ root, path, data, bytes, mustBeNew: expected === null, ...(typeof expected === 'string' ? { expected } : {}) })
  } catch (error) {
    const { code, message } = (error ?? {}) as { code?: string; message?: string }
    if (code === 'CHANGED' || code === 'GONE') throw new VaultFileChangedError(path, code === 'GONE')
    if (code === 'EXISTS') throw new Error(`File already exists: ${path}`)
    throw new Error(message || 'The file could not be saved.')
  }
}

/** Texts left by a write that was ended, and nothing when the shell cannot say. */
export async function vaultLeftoversNativeBlock(root: string): Promise<VaultLeftoverBlock[]> {
  const plugin = (await vaultWalkPluginBlock())?.plugin
  if (!plugin) return []
  return (await plugin.leftovers({ root, excludedDirNames: [...EXCLUDED_DIRS] })).files
}

/** Reads the plugin has not answered yet. Each holds one of its few places until the file has come. */
const reading = new Map<string, Promise<string>>()

const readKey = (root: string, path: string, forSync: boolean) => `${root}\n${path}\n${forSync}`

/** One read of a file at a time: asked for again at every sync, a file that never comes would take all the places. */
function readOnce(plugin: VaultWalkPluginBlock, root: string, path: string, forSync: boolean): Promise<string> {
  const key = readKey(root, path, forSync)
  const before = reading.get(key)
  if (before) return before
  const read: Promise<string> = plugin.read({ root, path, forSync }).then(({ data }) => data).finally(() => { if (reading.get(key) === read) reading.delete(key) })
  reading.set(key, read)
  return read
}

/**
 * One file's text, beside the line of the other plugin calls: a file iCloud has yet to bring holds up nothing
 * else. A sync's reads (`forSync`) have places of their own. After the changes of this file that were asked for before it.
 */
export async function readVaultFileNativeBlock(root: string, path: string, forSync = false): Promise<string> {
  return readOnce((await readyToRead(root, path)).plugin, root, path, forSync)
}

/** The same for bytes, in base64. */
export async function readVaultBytesNativeBlock(root: string, path: string): Promise<string> {
  return (await (await readyToRead(root, path)).plugin.read({ root, path, bytes: true })).data
}

async function readyToRead(root: string, path: string): Promise<{ plugin: VaultWalkPluginBlock }> {
  const plugin = (await vaultWalkPluginBlock())?.plugin
  if (!plugin) throw new Error('This works in the app on the iPhone and iPad.')
  await changing.get(`${root}\n${path}`)?.catch(() => undefined)
  return { plugin }
}
