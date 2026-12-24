// Vault access for review events:
//
//   reading/review/YYYY-MM-DD.<install>.jsonl
//
// One small file per local day per install, the layout the reading-span log
// uses and for the same two reasons: an append rewrites a few lines rather
// than a history, and two devices never write the same file.

import { isCertainlyMissingBlock, readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { inTurnBlock } from '@/services/lego_blocks/units/tabWritesBlock'
import {
  parseReadingReviewLogBlock,
  readingReviewDayKeyBlock,
  serializeReadingReviewLogBlock,
  type ReadingReviewEventBlock,
} from '@/services/lego_blocks/units/readingReviewBlock'

export const READING_REVIEW_DIR_BLOCK = 'reading/review'

const DAY_FILE_PATTERN_BLOCK = /^(?:\.)?(\d{4}-\d{2}-\d{2}\.[0-9a-f]{6,}\.jsonl)(?:\.icloud)?$/

/** Throws when the folder is there and cannot be listed: without the answers, everything answered would come up again. */
export async function readReadingReviewEventsBlock(fs: VaultFS): Promise<ReadingReviewEventBlock[]> {
  if (!(await fs.exists(READING_REVIEW_DIR_BLOCK)) && await isCertainlyMissingBlock(fs, READING_REVIEW_DIR_BLOCK)) return []
  const names = (await fs.list(READING_REVIEW_DIR_BLOCK)).files
  const files = new Set<string>()
  for (const name of names) {
    const match = DAY_FILE_PATTERN_BLOCK.exec(name)
    if (match) files.add(match[1])
  }
  const logs = await Promise.all([...files].map(async (file) => {
    try {
      return parseReadingReviewLogBlock(await fs.read(`${READING_REVIEW_DIR_BLOCK}/${file}`))
    } catch {
      return []
    }
  }))
  return logs.flat()
}

/** Throws when the write fails, so the caller can say the review was not saved. */
export async function appendReadingReviewEventBlock(
  fs: VaultFS,
  install: string,
  event: ReadingReviewEventBlock,
): Promise<void> {
  let prefix = ''
  for (const segment of READING_REVIEW_DIR_BLOCK.split('/')) {
    prefix = prefix ? `${prefix}/${segment}` : segment
    try {
      if (!(await fs.exists(prefix))) await fs.mkdir(prefix)
    } catch {
      // Concurrent create or already-exists.
    }
  }
  const path = `${READING_REVIEW_DIR_BLOCK}/${readingReviewDayKeyBlock(event.at)}.${install}.jsonl`
  /* Two cards answered quickly are two of these at once. */
  await inTurnBlock(path, async () => {
    const existing = (await readIfThereBlock(fs, path)) ?? ''
    await fs.write(path, `${existing}${existing && !existing.endsWith('\n') ? '\n' : ''}${serializeReadingReviewLogBlock([event])}`)
  })
}
