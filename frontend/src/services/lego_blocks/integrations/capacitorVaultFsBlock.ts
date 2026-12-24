// The vault on the iPhone and iPad, in two modes:
//   1. Relative mode: vaultRoot is relative (e.g. "LTM-Vault"), uses Directory.Documents
//   2. Absolute mode: vaultRoot starts with "/", converted to file:// URI, no directory param
// The absolute mode is used when the user picks a folder via UIDocumentPickerViewController
// (including iCloud Drive folders).

import type { ListedFiles, VaultEntry, VaultFS, VaultStat, VaultFileStatBlock } from '@/services/lego_blocks/integrations/fsBlock'
import { remoteLinkedCodeTargetBlock, remoteLinkedCodeReadBlock, remoteLinkedCodeReadBytesBlock, remoteLinkedCodeStatBlock } from '@/services/lego_blocks/integrations/linkedCodeOnGithubBlock'
import { replacePhoneFileBlock } from '@/services/lego_blocks/integrations/phoneFileReplaceBlock'
import { changeVaultFileNativeBlock, readVaultFileNativeBlock, walkVaultNativeBlock } from '@/services/lego_blocks/integrations/vaultWalkPluginBlock'
import { atomicTempPathBlock } from '@/services/lego_blocks/units/atomicWriteNamingBlock'
import { base64ToBytesBlock, bytesToBase64Block } from '@/services/lego_blocks/units/byteEncodingBlock'
import { logDebug } from '@/services/lego_blocks/units/debugLogBlock'
import { isLinkedDocumentPathBlock } from '@/services/lego_blocks/units/linkedDocumentPathBlock'
import { EXCLUDED_DIRS } from '@/services/lego_blocks/units/vaultConstantsBlock'
import { assertValidVaultPathBlock, vaultPathOrNullBlock } from '@/services/lego_blocks/units/vaultPathCheckBlock'
import { getSyncExcludedPathPrefixes, isFolderSyncSkippedBlock, isPathSyncExcluded } from '@/services/lego_blocks/units/vaultSyncExclusionsBlock'

// Build a fully-valid URL segment for the iOS Filesystem plugin. The plugin
// runs `URL(string:)` on the file:// URI; if any character is invalid (e.g. a
// raw space, '?', or '#'), construction fails and the plugin falls back to
// `addingPercentEncoding` over the whole string, which re-encodes our literal
// '%' characters (turning a '?' we encoded as '%3F' into '%253F') and breaks
// the path. encodeURIComponent encodes everything the URL parser needs —
// including spaces, '?', '#', and literal '%' — so the plugin accepts the
// URI as-is and decodes it correctly when hitting the filesystem.
function encodeFileUriSegmentBlock(segment: string): string {
  return encodeURIComponent(segment)
}

function isAlreadyExistsFilesystemErrorBlock(error: unknown): boolean {
  const maybeRecord = typeof error === 'object' && error !== null ? error as Record<string, unknown> : null
  const code = typeof maybeRecord?.code === 'string' ? maybeRecord.code : ''
  const message = error instanceof Error
    ? error.message
    : typeof maybeRecord?.message === 'string'
      ? maybeRecord.message
      : String(error)
  const normalized = message.toLowerCase()
  return code === 'OS-PLUG-FILE-0010'
    || normalized.includes('already exists')
    || normalized.includes('cannot be overwritten')
    || normalized.includes('eexist')
}

export class CapacitorVaultFS implements VaultFS {
  private vaultRoot: string
  private isAbsolute: boolean
  /** Only where the system has a Trash: iCloud Drive. The app's own folder on the device has none (tried on iOS 27), and nothing here erases instead. */
  readonly trash?: (path: string) => Promise<string | null>
  readonly untrash?: (path: string, trashedAt: string) => Promise<void>

  constructor(vaultRoot: string) {
    this.isAbsolute = vaultRoot.startsWith('/')
    this.vaultRoot = vaultRoot
    if (!vaultRoot.includes('/Mobile Documents/')) return
    this.trash = async path => (await changeVaultFileNativeBlock('trash', { root: vaultRoot, path: assertValidVaultPathBlock('trash', path) })).trashedAt
    this.untrash = (path, trashedAt) => changeVaultFileNativeBlock('untrash', { root: vaultRoot, path: assertValidVaultPathBlock('untrash', path), trashedAt })
  }

  private resolve(path: string): string {
    const base = path ? `${this.vaultRoot}/${path}` : this.vaultRoot
    // Capacitor Filesystem on iOS parses absolute paths as URLs, so '?' and '#'
    // would be interpreted as query/fragment separators and silently truncate
    // the path. Percent-encode them (and stray '%') per-segment before building
    // the file:// URI. The native plugin handles spaces/Unicode itself.
    if (this.isAbsolute) {
      const encoded = base
        .split('/')
        .map(encodeFileUriSegmentBlock)
        .join('/')
      return `file://${encoded}`
    }
    return base
  }

  private async fsOpts(path: string) {
    if (this.isAbsolute) {
      return { path: this.resolve(path) }
    }
    const { Directory } = await import('@capacitor/filesystem')
    return { path: this.resolve(path), directory: Directory.Documents }
  }

  async read(path: string): Promise<string> {
    const linked = remoteLinkedCodeTargetBlock(path)
    if (linked) return remoteLinkedCodeReadBlock(linked)
    const safePath = assertValidVaultPathBlock('read', path)
    const { Filesystem, Encoding } = await import('@capacitor/filesystem')
    const opts = await this.fsOpts(safePath)
    const result = await Filesystem.readFile({ ...opts, encoding: Encoding.UTF8 })
    return result.data as string
  }

  async readAside(path: string): Promise<string> {
    return await readVaultFileNativeBlock(this.vaultRoot, assertValidVaultPathBlock('read', path)) ?? this.read(path)
  }

  /** Crash-safe: write a temp beside the target, then rename over it.
   *
   *  `Filesystem.writeFile` truncates before writing, and on iPad that window
   *  is where the OS kills WebContent. For a `.excalidraw.md` — one JSON blob —
   *  a truncated file is not "lost recent strokes", it is an unparseable file:
   *  the whole drawing. See docs/contracts/DURABILITY.md.
   *
   *  Weaker than the Electron path in two ways, both unavoidable here and both
   *  still far better than truncating:
   *   - no `fsync`, so a power loss can still lose the bytes behind the rename;
   *   - `rename` may refuse an existing destination, so the target is moved
   *     aside for a moment (`replacePhoneFileBlock`). In that window it has no
   *     file, which is why `sweepAtomicTempsBlock` never removes a temp whose
   *     target is missing. */
  async write(path: string, data: string): Promise<void> {
    const safePath = assertValidVaultPathBlock('write', path)
    const { Filesystem, Encoding } = await import('@capacitor/filesystem')
    const tempPath = atomicTempPathBlock(safePath)
    const tempOpts = await this.fsOpts(tempPath)
    const finalOpts = await this.fsOpts(safePath)
    try {
      await Filesystem.writeFile({ ...tempOpts, data, encoding: Encoding.UTF8, recursive: true })
      await replacePhoneFileBlock(tempOpts, finalOpts)
    } catch (err) {
      await Filesystem.deleteFile(tempOpts).catch(() => {})
      throw err
    }
  }

  async readBytes(path: string): Promise<Uint8Array> {
    const linked = remoteLinkedCodeTargetBlock(path)
    if (linked) return remoteLinkedCodeReadBytesBlock(linked)
    const safePath = assertValidVaultPathBlock('readBytes', path)
    const { Filesystem } = await import('@capacitor/filesystem')
    const opts = await this.fsOpts(safePath)
    const result = await Filesystem.readFile(opts)
    if (typeof result.data === 'string') {
      return base64ToBytesBlock(result.data)
    }
    const arrayBuffer = await (result.data as Blob).arrayBuffer()
    return new Uint8Array(arrayBuffer)
  }

  async writeBytes(path: string, data: Uint8Array): Promise<void> {
    const safePath = assertValidVaultPathBlock('writeBytes', path)
    const { Filesystem } = await import('@capacitor/filesystem')
    const tempPath = atomicTempPathBlock(safePath)
    const tempOpts = await this.fsOpts(tempPath)
    const finalOpts = await this.fsOpts(safePath)
    try {
      await Filesystem.writeFile({
        ...tempOpts,
        data: bytesToBase64Block(data),
        recursive: true,
      })
      await replacePhoneFileBlock(tempOpts, finalOpts)
    } catch (err) {
      await Filesystem.deleteFile(tempOpts).catch(() => {})
      throw err
    }
  }

  async create(path: string, data: string): Promise<void> {
    // Not `exists`: that says no when it could not tell. Then nothing is created.
    if (!(await this.isMissing(path))) throw new Error(`File already exists: ${path}`)
    await this.write(path, data)
  }

  async list(path: string): Promise<ListedFiles> {
    const safePath = assertValidVaultPathBlock('list', path, { allowEmpty: true })
    const { Filesystem } = await import('@capacitor/filesystem')
    const exists = await this.exists(safePath).catch(() => false)
    if (!exists) return { files: [], folders: [] }
    const opts = await this.fsOpts(safePath)
    const result = await Filesystem.readdir(opts)
    const files: string[] = []
    const folders: string[] = []
    for (const f of result.files) {
      if (f.name.startsWith('.')) continue
      if (f.type === 'directory') folders.push(f.name)
      else files.push(f.name)
    }
    return { files, folders }
  }

  // readdir already carries each file's mtime: one bridge call for the folder
  async listFileStats(path: string): Promise<VaultFileStatBlock[]> {
    const safePath = assertValidVaultPathBlock('listFileStats', path, { allowEmpty: true })
    const { Filesystem } = await import('@capacitor/filesystem')
    const exists = await this.exists(safePath).catch(() => false)
    if (!exists) return []
    const result = await Filesystem.readdir(await this.fsOpts(safePath))
    return result.files
      .filter(f => f.type !== 'directory' && !f.name.startsWith('.'))
      .map(f => ({ name: f.name, mtimeMs: Number(f.mtime) || 0, size: Number(f.size) || 0 }))
  }

  async walkVault(extensions: string[] = ['.md']): Promise<VaultEntry[]> {
    // Fast path: one native call enumerates the entire tree (VaultWalkPlugin,
    // FileManager.enumerator). The readdir+stat walk below costs one WKWebView
    // bridge round trip PER DIRECTORY plus one PER FILE — thousands of
    // serialized calls that froze the app for minutes on every launch and
    // foreground sync. Falls back to the JS walk if the plugin is missing
    // (older installed shell newer web bundle, e.g. right after a rebuild).
    try {
      const native = await walkVaultNativeBlock(this.vaultRoot, extensions)
      if (native) return native
    } catch (err) {
      logDebug(
        'Native vault walk unavailable — falling back to readdir walk',
        err instanceof Error ? err.message : String(err),
        'fsBlock',
      )
    }

    const extSet = new Set(extensions)
    const entries: VaultEntry[] = []
    const excludedPrefixes = getSyncExcludedPathPrefixes()

    // walkByUri: use native-provided URIs from readdir results to avoid
    // encoding issues with special characters (?, #, %) in filenames.
    // Parallelized: subdirectories and file stats run concurrently for faster vault scans.
    const walk = async (dirPath: string, dirUri: string | null, relPrefix: string) => {
      const { Filesystem } = await import('@capacitor/filesystem')
      // Use the native URI when available (properly encoded); fall back to constructing our own
      const opts = dirUri
        ? { path: dirUri }
        : this.isAbsolute
          ? { path: `file://${dirPath}` }
          : { path: dirPath, directory: (await import('@capacitor/filesystem')).Directory.Documents }
      const result = await Filesystem.readdir(opts)

      const subdirPromises: Promise<void>[] = []
      const fileStatPromises: Promise<void>[] = []

      for (const item of result.files) {
        if (item.name.startsWith('.') || EXCLUDED_DIRS.has(item.name)) continue
        const relPath = relPrefix ? `${relPrefix}/${item.name}` : item.name
        if (excludedPrefixes.length > 0 && (item.type === 'directory' ? isFolderSyncSkippedBlock : isPathSyncExcluded)(relPath, excludedPrefixes)) continue
        // readdir returns a `uri` for each item that's already properly encoded
        const itemUri: string | undefined = item.uri

        if (item.type === 'directory') {
          const childDir = `${dirPath}/${item.name}`
          subdirPromises.push(
            walk(childDir, itemUri ?? null, relPath).catch(err => {
              // iCloud may list folder metadata for directories that were
              // deleted upstream but whose deletion hasn't synced down to this
              // device yet. The parent readdir returns them as type='directory',
              // but readdir on the child fails with OS-PLUG-FILE-0008. Catch
              // here so the failure doesn't bubble through the iOS plugin into
              // console.error (where it would surface in the debug panel).
              const message = err instanceof Error ? err.message : String(err)
              logDebug(`Skipped iCloud-stale subdirectory during walk: ${relPath}`, message, 'fsBlock')
            }),
          )
        } else {
          const ext = '.' + item.name.split('.').pop()?.toLowerCase()
          if (!extSet.has(ext || '')) continue
          // Use the native URI for stat to avoid encoding issues
          const stOpts = itemUri
            ? { path: itemUri }
            : this.isAbsolute
              ? { path: `file://${dirPath}/${item.name}` }
              : { path: `${dirPath}/${item.name}`, directory: (await import('@capacitor/filesystem')).Directory.Documents }
          fileStatPromises.push(
            Filesystem.stat(stOpts).then(st => {
              entries.push({
                path: relPath,
                size: st.size,
                mtime: (st.mtime || 0) / 1000,
                ctime: (st.ctime || st.mtime || 0) / 1000,
              })
            }).catch(err => {
              // iCloud placeholders not yet downloaded — same race as above.
              const message = err instanceof Error ? err.message : String(err)
              logDebug(`Skipped iCloud-stale file during walk stat: ${relPath}`, message, 'fsBlock')
            }),
          )
        }
      }

      // Wait for all subdirectories and file stats in parallel
      await Promise.all([...subdirPromises, ...fileStatPromises])
    }

    await walk(this.vaultRoot, null, '')
    return entries
  }

  async stat(path: string): Promise<VaultStat> {
    const linked = remoteLinkedCodeTargetBlock(path)
    if (linked) return remoteLinkedCodeStatBlock(linked)
    const safePath = assertValidVaultPathBlock('stat', path)
    const { Filesystem } = await import('@capacitor/filesystem')
    const opts = await this.fsOpts(safePath)
    const st = await Filesystem.stat(opts)
    return {
      size: st.size,
      mtime: (st.mtime || 0) / 1000,
      ctime: (st.ctime || st.mtime || 0) / 1000,
    }
  }

  async exists(path: string): Promise<boolean> {
    if (isLinkedDocumentPathBlock(path)) return this.stat(path).then(() => true, () => false)
    const safePath = vaultPathOrNullBlock('exists', path, { allowEmpty: true })
    if (safePath === null) return false
    if (!safePath) return true

    return this.isMissing(safePath).then(missing => !missing, () => false)
  }

  /** True only when a folder that could be listed does not hold it; throws when none could.
   *  A folder that cannot be listed may itself not be there yet, so its own folder is asked. */
  async isMissing(path: string): Promise<boolean> {
    const parts = path.replace(/\\/g, '/').split('/').filter(Boolean)
    const name = parts.pop()
    const { Filesystem, Directory } = await import('@capacitor/filesystem')
    // The vault itself: only one under Documents has a folder above it that may be asked.
    if (!name && this.isAbsolute) return false
    const listed = await (name
      ? Filesystem.readdir(await this.fsOpts(parts.join('/')))
      : Filesystem.readdir({ path: '', directory: Directory.Documents })
    ).catch(async (error: unknown) => {
      if (name && (parts.length > 0 || !this.isAbsolute) && await this.isMissing(parts.join('/'))) return null
      throw error
    })
    // `.NAME.icloud`: not downloaded yet, but there. Counted as absent, a fresh device put defaults over profile.json.
    const wanted = name ?? this.vaultRoot.split('/')[0]
    return !listed?.files.some(entry => entry.name === wanted || entry.name === `.${wanted}.icloud`)
  }

  async mkdir(path: string): Promise<void> {
    const safePath = assertValidVaultPathBlock('mkdir', path, { allowEmpty: true })
    const { Filesystem } = await import('@capacitor/filesystem')
    const opts = await this.fsOpts(safePath)
    const exists = await this.exists(safePath).catch(() => false)
    if (exists) return
    try {
      await Filesystem.mkdir({ ...opts, recursive: true })
    } catch (error) {
      if (isAlreadyExistsFilesystemErrorBlock(error)) return
      throw error
    }
  }

  async delete(path: string): Promise<void> {
    const safePath = assertValidVaultPathBlock('delete', path)
    const { Filesystem } = await import('@capacitor/filesystem')
    const opts = await this.fsOpts(safePath)
    await Filesystem.deleteFile(opts)
  }

  async rename(path: string, newPath: string): Promise<void> {
    await this.change('move', path, newPath)
  }

  async copy(path: string, newPath: string): Promise<void> {
    await this.change('copy', path, newPath)
  }

  private async change(what: 'move' | 'copy', path: string, newPath: string): Promise<void> {
    const [from, to] = [assertValidVaultPathBlock(what, path), assertValidVaultPathBlock(what, newPath)]
    await changeVaultFileNativeBlock(what, { root: this.vaultRoot, path: from, newPath: to })
  }

  async process(path: string, fn: (data: string) => string): Promise<void> {
    const content = await this.read(path)
    await this.write(path, fn(content))
  }
}

const DEFAULT_CAPACITOR_VAULT_ROOT = 'LTM-Vault'

export function normalizeCapacitorStoredVaultRoot(storedRoot: string | null): {
  vaultRoot: string
  normalizedStoredRoot: string | null
} {
  const stored = storedRoot ?? ''
  // cap-picker: prefix means a folder picked via native UIDocumentPickerViewController
  // The path after the prefix is an absolute POSIX path (e.g. /private/var/mobile/...)
  if (stored.startsWith('cap-picker:')) {
    return {
      vaultRoot: stored.slice('cap-picker:'.length),
      normalizedStoredRoot: null,
    }
  }
  // Relative path within Documents (e.g. "LTM-Vault")
  // Reject stale absolute paths from older versions
  if (stored.startsWith('/')) {
    return {
      vaultRoot: DEFAULT_CAPACITOR_VAULT_ROOT,
      normalizedStoredRoot: DEFAULT_CAPACITOR_VAULT_ROOT,
    }
  }
  const resolved = stored || DEFAULT_CAPACITOR_VAULT_ROOT
  return {
    vaultRoot: resolved,
    normalizedStoredRoot: null,
  }
}
