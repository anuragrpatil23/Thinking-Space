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
import { changeFileBlock } from '@/services/lego_blocks/integrations/changeFileBlock'
import { listIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { readOnceBlock } from '@/services/lego_blocks/integrations/readOnceBlock'
import {
  READING_MARKS_DIR_BLOCK,
  parseReadingMarkFileBlock,
  parseReadingMarkFileNameBlock,
  readingMarkFileNameBlock,
  serializeReadingMarkFileBlock,
  type ReadingMarkFileBlock,
  type ReadingMarkFileKindBlock,
} from '@/services/lego_blocks/units/readingMarkBlock'

export interface StoredReadingMarkFileBlock {
  install: string
  kind: ReadingMarkFileKindBlock
  file: ReadingMarkFileBlock
}

function sourceDirBlock(sourceId: string): string {
  return `${READING_MARKS_DIR_BLOCK}/${sourceId}`
}

/** Every install's files for one source. One that cannot be read now (not yet
 *  downloaded, half-synced, corrupt) is named in `unread`: it is not a file without
 *  marks. Throws when the folder itself cannot be read. */
export async function readReadingMarkFilesBlock(
  fs: VaultFS,
  sourceId: string,
): Promise<{ files: StoredReadingMarkFileBlock[]; unread: Array<{ install: string; kind: ReadingMarkFileKindBlock }> }> {
  const dir = sourceDirBlock(sourceId)
  const names = (await listIfThereBlock(fs, dir)).files

  const wanted = new Map<string, { install: string; kind: ReadingMarkFileKindBlock }>()
  for (const name of names) {
    const parsed = parseReadingMarkFileNameBlock(name)
    if (parsed) wanted.set(parsed.fileName, { install: parsed.install, kind: parsed.kind })
  }

  const files: StoredReadingMarkFileBlock[] = []
  const unread: Array<{ install: string; kind: ReadingMarkFileKindBlock }> = []
  await Promise.all([...wanted].map(async ([fileName, meta]) => {
    const file = await fs.read(`${dir}/${fileName}`).then(parseReadingMarkFileBlock, () => null)
    if (file) files.push({ ...meta, file })
    else unread.push(meta)
  }))
  return { files, unread }
}

/** `file` is null for one that is there and is no such file (half-synced, corrupt). */
const looked = readOnceBlock<{ install: string; kind: ReadingMarkFileKindBlock; file: ReadingMarkFileBlock | null }>((text, path) => {
  const named = parseReadingMarkFileNameBlock(path.slice(path.lastIndexOf('/') + 1))
  return named && { install: named.install, kind: named.kind, file: parseReadingMarkFileBlock(text) }
})

/** As readReadingMarkFilesBlock, for looking over every document at once: only what changed since the last look is
 *  read again. The files are shared between looks: nobody changes them in place, and nothing is written from them. */
export async function lookAtReadingMarkFilesBlock(fs: VaultFS, sourceId: string): Promise<{ files: StoredReadingMarkFileBlock[]; unread: number }> {
  const { values, unread } = await looked.folder(fs, sourceDirBlock(sourceId), '.json')
  const files = values.flatMap(({ file, ...meta }) => (file ? [{ ...meta, file }] : []))
  return { files, unread: unread.length + values.length - files.length }
}

/** Change one of this install's files as it is now, after every change before it in
 *  every window. `change` gets null when there is none, and answers null to leave it.
 *  One that is damaged is first copied beside it. Throws when the file cannot be read
 *  or the write fails: the caller keeps the journal entries until a write is known to
 *  have landed. */
export async function changeReadingMarkFileBlock(
  fs: VaultFS,
  sourceId: string,
  install: string,
  kind: ReadingMarkFileKindBlock,
  change: (file: ReadingMarkFileBlock | null) => ReadingMarkFileBlock | null,
): Promise<void> {
  const path = `${sourceDirBlock(sourceId)}/${readingMarkFileNameBlock(install, kind)}`
  await changeFileBlock(path, async (raw) => {
    const file = raw?.trim() ? parseReadingMarkFileBlock(raw) : null
    if (raw?.trim() && !file) await fs.write(`${path}.damaged-${Date.now()}`, raw)
    const next = change(file)
    return next && serializeReadingMarkFileBlock(next)
  }, fs)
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
  const names = (await listIfThereBlock(fs, from)).files
  const files = await Promise.all(names.map(async (name) => ({ name, text: await fs.read(`${from}/${name}`) })))
  for (const { name, text } of files) {
    let isThere = false
    await changeFileBlock(`${to}/${name}`, (there) => {
      const next = there === null ? text : joinedFilesBlock(there, text)
      isThere = next !== null
      return next
    }, fs)
    if (isThere) await fs.delete(`${from}/${name}`)
  }
}

/** The folder name of every source that has marks. */
export async function listReadingMarkSourceIdsBlock(fs: VaultFS): Promise<string[]> {
  return (await listIfThereBlock(fs, READING_MARKS_DIR_BLOCK)).folders.filter((name) => !name.startsWith('.'))
}
