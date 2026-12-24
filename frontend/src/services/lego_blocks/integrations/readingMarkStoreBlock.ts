// Vault access for reading marks.
//
// Layout (docs/contracts/HIGHLIGHTS.md):
//
//   reading/highlights/<sourceId>/<install>.json       text marks
//   reading/highlights/<sourceId>/<install>.ink.json   ink marks
//
// A device writes only the two files that carry its own install id and reads
// everyone's. Same reasoning as the per-install reading day files and reading
// positions: a file two devices both rewrite is an iCloud conflict, and the
// losing device's marks are gone with no error anywhere.

import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { isCertainlyMissingBlock, readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import {
  READING_MARKS_DIR_BLOCK,
  parseReadingMarkFileBlock,
  parseReadingMarkFileNameBlock,
  readingMarkFileNameBlock,
  serializeReadingMarkFileBlock,
  type ReadingMarkFileBlock,
  type ReadingMarkFileKindBlock,
} from '@/services/lego_blocks/units/readingMarkBlock'
import { inTurnBlock } from '@/services/lego_blocks/units/tabWritesBlock'

export interface StoredReadingMarkFileBlock {
  install: string
  kind: ReadingMarkFileKindBlock
  file: ReadingMarkFileBlock
}

function sourceDirBlock(sourceId: string): string {
  return `${READING_MARKS_DIR_BLOCK}/${sourceId}`
}

async function ensureDirBlock(fs: VaultFS, dir: string): Promise<void> {
  let prefix = ''
  for (const segment of dir.split('/')) {
    prefix = prefix ? `${prefix}/${segment}` : segment
    try {
      if (!(await fs.exists(prefix))) await fs.mkdir(prefix)
    } catch {
      // Concurrent create or already-exists.
    }
  }
}

/** What is in a folder of marks, or null when there certainly is none. Throws when nobody can say:
 *  a folder that could not be read is not a document without marks. */
async function listDirBlock(fs: VaultFS, dir: string): Promise<{ files: string[]; folders: string[] } | null> {
  if (!(await fs.exists(dir)) && await isCertainlyMissingBlock(fs, dir)) return null
  return fs.list(dir)
}

/** Every install's files for one source. A file that cannot be read (not yet
 *  downloaded, half-synced, corrupt) does not fail the rest: the copy in `known`
 *  stands for it when there is one, and it is read again on the next load. */
export async function readReadingMarkFilesBlock(
  fs: VaultFS,
  sourceId: string,
  known: readonly StoredReadingMarkFileBlock[] = [],
): Promise<StoredReadingMarkFileBlock[]> {
  const dir = sourceDirBlock(sourceId)
  const names = (await listDirBlock(fs, dir))?.files ?? []

  const wanted = new Map<string, { install: string; kind: ReadingMarkFileKindBlock }>()
  for (const name of names) {
    const parsed = parseReadingMarkFileNameBlock(name)
    if (parsed) wanted.set(parsed.fileName, { install: parsed.install, kind: parsed.kind })
  }

  const loaded = await Promise.all([...wanted].map(async ([fileName, meta]) => {
    const file = await fs.read(`${dir}/${fileName}`).then(parseReadingMarkFileBlock, () => null)
    return file ? { ...meta, file } : known.find((entry) => entry.install === meta.install && entry.kind === meta.kind) ?? null
  }))
  return loaded.filter((entry): entry is StoredReadingMarkFileBlock => entry !== null)
}

/** One install file, or null when it does not exist. For the writer, which puts
 *  the whole file back: a file that is there and cannot be read throws, so its
 *  marks are never written over. One that is damaged is first copied beside it. */
export async function readReadingMarkFileBlock(
  fs: VaultFS,
  sourceId: string,
  install: string,
  kind: ReadingMarkFileKindBlock,
): Promise<ReadingMarkFileBlock | null> {
  const path = `${sourceDirBlock(sourceId)}/${readingMarkFileNameBlock(install, kind)}`
  const raw = await readIfThereBlock(fs, path)
  if (raw === null || raw.trim() === '') return null
  const file = parseReadingMarkFileBlock(raw)
  if (!file) await fs.write(`${path}.damaged-${Date.now()}`, raw)
  return file
}

/** Read and write one install file with nobody in between: the windows of the app share an install, so they share its files. */
export function changeReadingMarkFileInTurnBlock<T>(
  sourceId: string,
  install: string,
  kind: ReadingMarkFileKindBlock,
  work: () => Promise<T>,
): Promise<T> {
  return inTurnBlock(`${sourceDirBlock(sourceId)}/${readingMarkFileNameBlock(install, kind)}`, work)
}

/** Throws when the write fails: the caller keeps the journal entries until a
 *  write is known to have landed. */
export async function writeReadingMarkFileBlock(
  fs: VaultFS,
  sourceId: string,
  install: string,
  kind: ReadingMarkFileKindBlock,
  file: ReadingMarkFileBlock,
): Promise<void> {
  const dir = sourceDirBlock(sourceId)
  await ensureDirBlock(fs, dir)
  await fs.write(`${dir}/${readingMarkFileNameBlock(install, kind)}`, serializeReadingMarkFileBlock(file))
}

/** Two copies of one device's file as one: of each mark the newest. Null when one of them cannot be read. */
function joinedFilesBlock(there: string, coming: string): string | null {
  const [kept, added] = [parseReadingMarkFileBlock(there), parseReadingMarkFileBlock(coming)]
  if (!kept || !added) return null
  const marks = { ...kept.marks }
  for (const [id, mark] of Object.entries(added.marks)) if (!marks[id] || marks[id].upd < mark.upd) marks[id] = mark
  return serializeReadingMarkFileBlock({ ...kept, marks, unread: { ...added.unread, ...kept.unread } })
}

/** Every device's file of a source goes to another folder. All are read before the first is written, and each is
 *  taken away only once it is there: cut off in between, marks are there twice and never gone. */
export async function moveReadingMarkFolderBlock(fs: VaultFS, fromId: string, toId: string): Promise<void> {
  const [from, to] = [sourceDirBlock(fromId), sourceDirBlock(toId)]
  const names = (await listDirBlock(fs, from))?.files ?? []
  const files = await Promise.all(names.map(async (name) => ({ name, text: await fs.read(`${from}/${name}`) })))
  await ensureDirBlock(fs, to)
  for (const { name, text } of files) {
    await inTurnBlock(`${to}/${name}`, async () => {
      const there = await readIfThereBlock(fs, `${to}/${name}`)
      const next = there === null ? text : joinedFilesBlock(there, text)
      if (next === null) return
      await fs.write(`${to}/${name}`, next)
      await fs.delete(`${from}/${name}`)
    })
  }
}

/** The folder name of every source that has marks. */
export async function listReadingMarkSourceIdsBlock(fs: VaultFS): Promise<string[]> {
  return ((await listDirBlock(fs, READING_MARKS_DIR_BLOCK))?.folders ?? []).filter((name) => !name.startsWith('.'))
}
