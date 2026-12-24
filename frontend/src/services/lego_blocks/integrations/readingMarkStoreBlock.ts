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

/** Every install's files for one source. A file that cannot be read (not yet
 *  downloaded, half-synced, corrupt) is left out rather than failing the rest:
 *  it contributes nothing now and is read again on the next load. */
export async function readReadingMarkFilesBlock(
  fs: VaultFS,
  sourceId: string,
): Promise<StoredReadingMarkFileBlock[]> {
  const dir = sourceDirBlock(sourceId)
  let names: string[]
  try {
    if (!(await fs.exists(dir))) return []
    names = (await fs.list(dir)).files
  } catch {
    return []
  }

  const wanted = new Map<string, { install: string; kind: ReadingMarkFileKindBlock }>()
  for (const name of names) {
    const parsed = parseReadingMarkFileNameBlock(name)
    if (parsed) wanted.set(parsed.fileName, { install: parsed.install, kind: parsed.kind })
  }

  const loaded = await Promise.all([...wanted].map(async ([fileName, meta]) => {
    try {
      const file = parseReadingMarkFileBlock(await fs.read(`${dir}/${fileName}`))
      return file ? { ...meta, file } : null
    } catch {
      return null
    }
  }))
  return loaded.filter((entry): entry is StoredReadingMarkFileBlock => entry !== null)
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

/** The folder name of every source that has marks. */
export async function listReadingMarkSourceIdsBlock(fs: VaultFS): Promise<string[]> {
  try {
    if (!(await fs.exists(READING_MARKS_DIR_BLOCK))) return []
    return (await fs.list(READING_MARKS_DIR_BLOCK)).folders.filter((name) => !name.startsWith('.'))
  } catch {
    return []
  }
}
