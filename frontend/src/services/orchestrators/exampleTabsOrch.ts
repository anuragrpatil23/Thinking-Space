import { getVaultFS, isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import { isCertainlyMissingBlock, readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { logWarn } from '@/services/lego_blocks/units/debugLogBlock'
import { csvCellBlock } from '@/services/lego_blocks/units/csvLineBlock'
import type { ExampleFileBlock, ExampleTabBlock } from '@/services/lego_blocks/units/exampleTabBlock'
import { setExampleTabShownBlock } from '@/services/lego_blocks/units/exampleTabsShownBlock'
import { toTabDayBlock } from '@/services/lego_blocks/units/tabFormatBlock'

// Trying an example tab, and taking it away again.
//
// `Try it` writes the example's made-up files into its own folder (`Example-tabs/Interviews`) and keeps
// a list of them there, each with its fingerprint. Taking it away looks each one up: a file still
// exactly as it was written may be deleted, once the person has said so; one that changed since,
// or that they added, is theirs and stays (docs/contracts/DURABILITY.md, no silent deletes).

/** The list, in the example's own folder. */
export const EXAMPLE_LIST_NAME_ORCH = 'example-files.json'

export interface ExampleFilesStateOrch {
  /** Made up, and still as written. Vault-relative. */
  untouched: string[]
  /** Made up, and changed since. */
  changed: string[]
}

type FileList = Record<string, string>
const listPath = (example: ExampleTabBlock) => `${example.folder}/${EXAMPLE_LIST_NAME_ORCH}`

async function fingerprint(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>)
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

/** A file's bytes. A value is written as JSON, which YAML reads as it is. */
export function exampleFileBytesOrch(file: ExampleFileBlock): Uint8Array {
  if ('bytes' in file) return file.bytes
  const text = 'columns' in file
    ? [['id', ...file.columns], ...file.rows.map((row, at) => [`row-${at + 1}`, ...row])].map(row => row.map(cell => csvCellBlock(cell === null || cell === undefined ? '' : String(cell))).join(',')).join('\n')
    : ['---', ...Object.entries(file.fields).filter(([, value]) => value !== null && value !== undefined).map(([key, value]) => `${key}: ${JSON.stringify(value)}`), '---', file.body ?? ''].join('\n')
  return new TextEncoder().encode(`${text.replace(/\n+$/, '')}\n`)
}

/** Only inside the example's own folder, whatever its files say. */
function placeOf(example: ExampleTabBlock, path: string): string {
  if (!/^Example-tabs\/[^/]+$/.test(example.folder) || path.startsWith('/') || path.split('/').some(part => !part || part.startsWith('.')) || path === EXAMPLE_LIST_NAME_ORCH) {
    throw new Error(`"${path}" is not a place for an example's file.`)
  }
  return `${example.folder}/${path}`
}

async function readList(example: ExampleTabBlock): Promise<FileList> {
  const text = await readIfThereBlock(getVaultFS(), listPath(example))
  if (text === null) return {}
  const list: unknown = JSON.parse(text)
  if (!list || typeof list !== 'object' || Array.isArray(list)) return {}
  // The list is a file anyone can edit: nothing it names outside the folder is ever touched.
  return Object.fromEntries(Object.entries(list as FileList).filter(([path, print]) => typeof print === 'string' && path.startsWith(`${example.folder}/`) && !path.split('/').some(part => part === '..' || part === '.' || part === '')))
}

/** Write the example's made-up files. A file already there is left as it is, so trying it again loses nothing. */
export async function writeExampleFilesOrch(example: ExampleTabBlock, today: string): Promise<{ written: number; kept: number }> {
  const files = (await example.files()).default(today)
  const fs = getVaultFS()
  const list = await readList(example)
  const folders = new Set<string>()
  let written = 0
  for (const file of files) {
    const path = placeOf(example, file.path)
    if (!(await isCertainlyMissingBlock(fs, path))) continue
    const folder = path.slice(0, path.lastIndexOf('/'))
    if (!folders.has(folder)) {
      if (!(await fs.exists(folder).catch(() => false))) await fs.mkdir(folder)
      folders.add(folder)
    }
    const bytes = exampleFileBytesOrch(file)
    // Listed before it is written: if this stops halfway, nothing made up is left unlisted.
    list[path] = await fingerprint(bytes)
    if (written === 0) await fs.write(listPath(example), JSON.stringify(list, null, 2))
    if ('bytes' in file) await fs.writeBytes(path, bytes)
    else await fs.write(path, new TextDecoder().decode(bytes))
    written += 1
  }
  if (written > 0) await fs.write(listPath(example), JSON.stringify(list, null, 2))
  return { written, kept: files.length - written }
}

/** Which of the made-up files are still as they were written. */
export async function readExampleFilesOrch(example: ExampleTabBlock): Promise<ExampleFilesStateOrch> {
  const fs = getVaultFS()
  const state: ExampleFilesStateOrch = { untouched: [], changed: [] }
  for (const [path, print] of Object.entries(await readList(example))) {
    if (!(await fs.exists(path))) continue
    const same = await fs.readBytes(path).then(fingerprint).then(now => now === print, () => false)
    state[same ? 'untouched' : 'changed'].push(path)
  }
  return state
}

/**
 * Delete the made-up files that are still as they were written, and nothing else. Call it only
 * after the person said yes. Each is looked at again just before, in case it changed meanwhile.
 */
export async function deleteExampleFilesOrch(example: ExampleTabBlock): Promise<{ deleted: number; kept: string[] }> {
  const fs = getVaultFS()
  const list = await readList(example)
  const kept: string[] = []
  let deleted = 0
  for (const [path, print] of Object.entries(list)) {
    if (!(await fs.exists(path))) continue
    const same = await fs.readBytes(path).then(fingerprint).then(now => now === print, () => false)
    if (!same) { kept.push(path); continue }
    await fs.delete(path)
    deleted += 1
  }
  if (await fs.exists(listPath(example))) await fs.delete(listPath(example))
  // Example-tabs/ too, once the last example has gone from it.
  if (await removeEmptyFolders(example.folder)) await removeEmptyParent(example.folder)
  return { deleted, kept }
}

/**
 * Folders with nothing in them, from the inside out. One with any file stays, hidden ones too: the
 * desktop app and the browser refuse to remove it. An iPhone would remove it with all it holds,
 * and a file iCloud has not brought down yet looks like nothing there, so there folders are left.
 */
async function removeEmptyFolders(folder: string): Promise<boolean> {
  if (isCapacitorNative()) return false
  const fs = getVaultFS()
  if (!(await fs.exists(folder).catch(() => false))) return true
  const { files, folders } = await fs.list(folder)
  let empty = files.length === 0
  for (const name of folders) if (!(await removeEmptyFolders(`${folder}/${name.split('/').pop()}`))) empty = false
  if (!empty) return false
  // A folder in iCloud Drive can refuse to go for a moment after its files did: try again, briefly.
  for (const wait of [0, 400, 1500]) {
    if (wait) await new Promise(resolve => setTimeout(resolve, wait))
    try {
      await fs.delete(folder)
      return true
    } catch (error) {
      if (wait === 1500) logWarn(`Could not remove the empty folder "${folder}"`, error instanceof Error ? error.message : String(error), 'exampleTabs')
    }
  }
  return false
}

/** The folder every example's folder is in, only when nothing at all is left in it. */
async function removeEmptyParent(folder: string): Promise<void> {
  const parent = folder.slice(0, folder.lastIndexOf('/'))
  const fs = getVaultFS()
  if (!parent || !(await fs.exists(parent).catch(() => false))) return
  const { files, folders } = await fs.list(parent)
  if (files.length === 0 && folders.length === 0) await fs.delete(parent).catch(() => {})
}

/** Try it: its made-up files, then its place on the side rail. In that order, so a tab never opens on nothing. */
export async function tryExampleTabOrch(id: string, example: ExampleTabBlock, today = toTabDayBlock()): Promise<void> {
  await writeExampleFilesOrch(example, today)
  setExampleTabShownBlock(id, true)
}

/** Remove: off the side rail, and its untouched files too when the person said so. */
export async function removeExampleTabOrch(id: string, example: ExampleTabBlock, withFiles: boolean): Promise<{ deleted: number; kept: string[] }> {
  const result = withFiles ? await deleteExampleFilesOrch(example) : { deleted: 0, kept: [] }
  setExampleTabShownBlock(id, false)
  return result
}
