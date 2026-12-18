import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { insideTabDataFoldersBlock, tabDataFoldersBlock } from '@/services/lego_blocks/units/tabDataFoldersBlock'

// Any file in a tab's data folders, whatever its kind: list it, fingerprint
// it, move it. For tabs that keep originals (statements, receipts, PDFs)
// beside their notes: drop a file in an inbox, read it, file it away.
//
// Every path is vault-relative and must sit inside one of the tab's folders
// (its own `personal-tabs/<id>`, plus the `dataFolders` its manifest
// declares; tabDataFoldersBlock.ts). There is no delete: a tab never needs
// one, and a move never loses the original (docs/contracts/DURABILITY.md).

export interface TabFileBlock {
  /** Vault-relative. */
  path: string
  name: string
  /** Bytes. */
  size: number
  /** When it last changed, as an ISO time. */
  modified: string
}

function inside(tab: string, path: string, kind: string): string {
  const clean = insideTabDataFoldersBlock(tab, path)
  if (!clean) {
    throw new Error(`${kind} "${path}" is not in one of this tab's folders (${tabDataFoldersBlock(tab).join(', ')}). Declare the folder in the tab's dataFolders.`)
  }
  return clean
}

const parentOf = (path: string): string => path.split('/').slice(0, -1).join('/')

/** Every file directly in a folder, of any kind, by name. Hidden files are left out. An absent folder has none. */
export async function listTabFilesOrch(tab: string, folder: string): Promise<TabFileBlock[]> {
  const clean = inside(tab, folder, 'Folder')
  const fs = getVaultFS()
  if (!(await fs.exists(clean).catch(() => false))) return []
  let files: TabFileBlock[]
  if (fs.listFileStats) {
    const stats = await fs.listFileStats(clean)
    files = stats.map(stat => ({ path: `${clean}/${stat.name}`, name: stat.name, size: stat.size, modified: new Date(stat.mtimeMs).toISOString() }))
  } else {
    const { files: names } = await fs.list(clean)
    files = await Promise.all(names.filter(name => !name.startsWith('.')).map(async (name) => {
      const stat = await fs.stat(`${clean}/${name}`)
      return { path: `${clean}/${name}`, name, size: stat.size, modified: new Date(stat.mtime * 1000).toISOString() }
    }))
  }
  return files.sort((a, b) => a.name.localeCompare(b.name))
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>)
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

/** The file's SHA-256, as lowercase hex: the same text `sha256sum` and Python's hashlib give. */
export async function hashTabFileOrch(tab: string, path: string): Promise<string> {
  return sha256Hex(await getVaultFS().readBytes(inside(tab, path, 'File')))
}

/**
 * Move a file to another place in the tab's folders, never losing it:
 *
 * 1. refuses when `to` already holds a different file (it never overwrites);
 * 2. writes the copy, creating missing folders, and checks its SHA-256
 *    against the original's;
 * 3. only then removes the original, and checks that it is gone.
 *
 * Stopped at any point (the app closed, the disk full), the original is
 * still in place. If `to` already holds an identical copy (a move that was
 * stopped after step 2), the move finishes by removing the original.
 */
export async function moveTabFileOrch(tab: string, from: string, to: string): Promise<void> {
  const source = inside(tab, from, 'File')
  const target = inside(tab, to, 'Destination')
  if (source === target) throw new Error(`"${from}" is already there.`)
  const fs = getVaultFS()
  const bytes = await fs.readBytes(source)
  const sourceHash = await sha256Hex(bytes)

  if (await fs.exists(target)) {
    const existing = await sha256Hex(await fs.readBytes(target)).catch(() => null)
    if (existing !== sourceHash) throw new Error(`"${to}" already exists. Nothing was moved; both files are as they were.`)
  } else {
    const folder = parentOf(target)
    if (folder && !(await fs.exists(folder).catch(() => false))) await fs.mkdir(folder)
    await fs.writeBytes(target, bytes)
    const copied = await sha256Hex(await fs.readBytes(target))
    if (copied !== sourceHash) throw new Error(`The copy at "${to}" does not match "${from}". The original is still in place.`)
  }

  await fs.delete(source)
  if (await fs.exists(source)) throw new Error(`"${from}" was copied to "${to}", but the original could not be removed.`)
}
