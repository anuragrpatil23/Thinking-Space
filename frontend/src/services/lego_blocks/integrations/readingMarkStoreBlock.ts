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
import { readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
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

/** The folder name of every source that has marks. */
export async function listReadingMarkSourceIdsBlock(fs: VaultFS): Promise<string[]> {
  try {
    if (!(await fs.exists(READING_MARKS_DIR_BLOCK))) return []
    return (await fs.list(READING_MARKS_DIR_BLOCK)).folders.filter((name) => !name.startsWith('.'))
  } catch {
    return []
  }
}
