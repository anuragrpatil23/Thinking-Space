import { changeFileBlock } from '@/services/lego_blocks/integrations/changeFileBlock'
import { getVaultFS, type VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { isCertainlyMissingBlock, readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { parseMarkdownFrontmatterBlock } from '@/services/lego_blocks/units/markdownFrontmatterBlock'
import { cleanTabVaultPathBlock, TAB_FOLDER_GRANTS_ROOT_BLOCK } from '@/services/lego_blocks/units/tabDataFoldersBlock'
import { VaultFileChangedError } from '@/services/lego_blocks/units/vaultFileChangedBlock'
import { announceTabWriteBlock, inTurnBlock } from '@/services/lego_blocks/units/tabWritesBlock'
import type { TabFileBlock } from '@/services/orchestrators/tabFilesOrch'

// Any text file in the vault, for a tab that works on what the person already keeps there: read
// it, list a folder, write it back. No list of folders: a tab may read and write the whole vault
// (Anurag, 2026-12-23; docs/contracts/SECURITY.md). What protects a file is how it is written:
// the writer must say what it read, and a file that says something else by then is left alone.
//
// Not for the tab's own records, logs and settings (tabDataOrch.ts), nor for taking in originals
// such as PDFs (tabFilesOrch.ts). There is no delete here: that is trashTabFilesOrch.

function insideVault(path: string, kind: string): string {
  const clean = cleanTabVaultPathBlock(path)
  if (!clean) {
    throw new Error(`${kind} "${path}" must be a path inside the vault, such as "projects/garden.md". Hidden folders and files (.git, .obsidian, .thinking-space) are the apps' own and are not opened to tabs.`)
  }
  return clean
}

const parentOf = (path: string): string => path.split('/').slice(0, -1).join('/')
const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

async function textIfThere(fs: VaultFS, path: string): Promise<string | null> {
  try {
    return await readIfThereBlock(fs, path)
  } catch (error) {
    throw new Error(`"${path}" is there but could not be read: ${reasonOf(error)}`)
  }
}

/** The file's text, or null only when there certainly is no such file. Throws when it is there and cannot be read. */
export async function readTabVaultTextOrch(path: string): Promise<string | null> {
  return textIfThere(getVaultFS(), insideVault(path, 'File'))
}

export interface TabVaultNoteBlock {
  /** What stands between the `---` lines at the top; `{}` when there is nothing. A day is text, "2026-12-23". */
  fields: Record<string, unknown>
  /** The note without them. */
  body: string
  /** The whole file, as read: what writeTabVaultTextOrch wants as `was`. */
  text: string
}

/** YAML makes a Date of an unquoted day, which shows as the day before to the west of London. */
function withDaysAsText(value: unknown): unknown {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString().replace('T00:00:00.000Z', '')
  if (Array.isArray(value)) return value.map(withDaysAsText)
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, withDaysAsText(inner)]))
  return value
}

/** A markdown note, taken apart. Null when there is no such note; throws when its fields cannot be made out. */
export async function readTabVaultNoteOrch(path: string): Promise<TabVaultNoteBlock | null> {
  const text = await readTabVaultTextOrch(path)
  if (text === null) return null
  try {
    const { frontmatter, body } = parseMarkdownFrontmatterBlock(text)
    return { fields: withDaysAsText(frontmatter) as Record<string, unknown>, body, text }
  } catch (error) {
    throw new Error(`The fields at the top of "${path}" could not be made out: ${reasonOf(error)}`)
  }
}

export interface TabVaultListOptionsBlock {
  /** Also the files in the folders inside it. */
  deep?: boolean
  /** Only these, such as `['.md', '.csv']`. Every kind when left out. */
  extensions?: string[]
}

/**
 * The files in a folder, by path; `''` is the whole vault. Hidden files are left out. A folder
 * that is not there has none; one that cannot be read throws, so that "none" always means none.
 */
export async function listTabVaultFilesOrch(folder: string, { deep = false, extensions }: TabVaultListOptionsBlock = {}): Promise<TabFileBlock[]> {
  const fs = getVaultFS()
  const wanted = extensions?.map(extension => `.${extension.replace(/^\./, '').toLowerCase()}`)
  const isWanted = (name: string) => !name.startsWith('.') && (!wanted || wanted.some(extension => name.toLowerCase().endsWith(extension)))

  const walk = async (at: string): Promise<TabFileBlock[]> => {
    const listed = await fs.list(at).then(async (found) => {
      // The phone lists a folder it could not reach as empty; asked outright, it throws then.
      if (at && !found.files.length && !found.folders.length) await fs.isMissing?.(at)
      return found
    }).catch(async (error: unknown) => {
      if (at && await isCertainlyMissingBlock(fs, at)) return null
      throw new Error(`The folder "${at}" could not be read: ${reasonOf(error)}`)
    })
    if (!listed) return []
    const inside = (name: string) => (at ? `${at}/${name}` : name)
    const names = listed.files.filter(isWanted)
    const stats = names.length > 0 && fs.listFileStats ? new Map((await fs.listFileStats(at)).map(stat => [stat.name, stat])) : null
    const here = names.map(async (name): Promise<TabFileBlock> => {
      const known = stats?.get(name)
      if (known) return { path: inside(name), name, size: known.size, modified: new Date(known.mtimeMs).toISOString() }
      const stat = await fs.stat(inside(name))
      return { path: inside(name), name, size: stat.size, modified: new Date(stat.mtime * 1000).toISOString() }
    })
    const below = deep ? listed.folders.filter(name => !name.startsWith('.')).map(name => walk(inside(name))) : []
    // Waited for together: a folder below that fails while the files here are still read is caught too.
    const [files, deeper] = await Promise.all([Promise.all(here), Promise.all(below)])
    return [...files, ...deeper.flat()]
  }

  const files = await walk(folder.trim() === '' ? '' : insideVault(folder, 'Folder'))
  return files.sort((a, b) => a.path.localeCompare(b.path))
}

/** The file says something else than the tab last read, so nothing was written. */
export class TabVaultFileChangedBlock extends Error {
  readonly path: string
  /** What the file says now; null when it is gone. */
  readonly now: string | null

  constructor(path: string, now: string | null) {
    super(now === null
      ? `"${path}" is no longer there. Nothing was saved.`
      : `"${path}" was changed by something else in the meantime. Nothing was saved.`)
    this.name = 'TabVaultFileChangedBlock'
    this.path = path
    this.now = now
  }
}

function fileToWrite(path: string): string {
  const target = insideVault(path, 'File')
  if (target === TAB_FOLDER_GRANTS_ROOT_BLOCK || target.startsWith(`${TAB_FOLDER_GRANTS_ROOT_BLOCK}/`)) {
    throw new Error(`"${path}" is where the folders the person gave each tab are kept. Only Settings writes there.`)
  }
  return target
}

/** Bytes that are not text were lost in the reading; written back, they would be lost for good. */
function refuseUnlessText(now: string | null, path: string): void {
  if (now?.includes('\uFFFD')) throw new Error(`"${path}" is not a plain text file. Nothing was saved.`)
}

/**
 * Write a text file anywhere in the vault. `was` is the text the tab read before it made its
 * change, or null for a file that should not be there yet. When the file says something else by
 * now, nothing is written and it throws a TabVaultFileChangedBlock that carries the text there now.
 *
 * On the desktop a write that is cut off leaves the old file whole. No copy of the old text is
 * kept after a good write.
 */
export async function writeTabVaultTextOrch(tab: string, path: string, text: string, { was }: { was: string | null }): Promise<void> {
  const target = fileToWrite(path)
  if (was !== null && typeof was !== 'string') {
    throw new Error(`Say what "${path}" said when it was read (was: the text), or was: null for a new file.`)
  }
  await inTurnBlock(target, async () => {
    const fs = getVaultFS()
    const now = await textIfThere(fs, target)
    if (now === text) return
    if (now !== was) throw new TabVaultFileChangedBlock(target, now)
    refuseUnlessText(now, path)
    const folder = parentOf(target)
    if (now === null && folder && !(await fs.exists(folder).catch(() => false))) await fs.mkdir(folder)
    await fs.write(target, text, { expected: now }).catch(async (error: unknown) => {
      if (!(error instanceof VaultFileChangedError)) throw error
      throw new TabVaultFileChangedBlock(target, await textIfThere(fs, target))
    })
    if ((await fs.read(target)) !== text) throw new Error(`"${path}" did not save correctly.`)
  })
  announceTabWriteBlock(tab)
}

/**
 * Change a text file by a rule that holds whatever it says by now: a row added, one value set.
 * `change` is given the text as it is then, or null when there is no such file, and answers the
 * whole new text, or null to leave it. It can be asked twice, so it does nothing but answer. For
 * what a person changed on screen use writeTabVaultTextOrch, which refuses when the file moved on.
 */
export async function changeTabVaultTextOrch(tab: string, path: string, change: (now: string | null) => string | null): Promise<void> {
  const target = fileToWrite(path)
  let isChanged = false
  await changeFileBlock(target, (now) => {
    const next = change(now)
    isChanged = next !== null && next !== now
    if (isChanged) refuseUnlessText(now, path)
    return next
  })
  if (isChanged) announceTabWriteBlock(tab)
}
