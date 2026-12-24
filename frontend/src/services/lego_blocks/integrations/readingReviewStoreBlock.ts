// Vault access for review events:
//
//   reading/review/YYYY-MM-DD.<install>.jsonl
//
// One small file per local day per install, the layout the reading-span log
// uses and for the same two reasons: an append rewrites a few lines rather
// than a history, and two devices never write the same file.

import { addLinesBlock, changeFileBlock } from '@/services/lego_blocks/integrations/changeFileBlock'
import { listIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import {
  parseReadingReviewLogBlock,
  readingReviewDayKeyBlock,
  serializeReadingReviewLogBlock,
  type ReadingReviewEventBlock,
} from '@/services/lego_blocks/units/readingReviewBlock'

export const READING_REVIEW_DIR_BLOCK = 'reading/review'

const DAY_FILE_PATTERN_BLOCK = /^(?:\.)?(\d{4}-\d{2}-\d{2}\.[0-9a-f]{6,}\.jsonl)(?:\.icloud)?$/

/** Throws when the folder or a day in it cannot be read: without its answers, what was answered would come up again. */
export async function readReadingReviewEventsBlock(fs: VaultFS): Promise<ReadingReviewEventBlock[]> {
  const names = (await listIfThereBlock(fs, READING_REVIEW_DIR_BLOCK)).files
  const files = new Set<string>()
  for (const name of names) {
    const match = DAY_FILE_PATTERN_BLOCK.exec(name)
    if (match) files.add(match[1])
  }
  const logs = await Promise.all([...files].map(async (file) =>
    parseReadingReviewLogBlock(await fs.read(`${READING_REVIEW_DIR_BLOCK}/${file}`))))
  return logs.flat()
}

/** Throws when the write fails, so the caller can say the review was not saved. */
export async function appendReadingReviewEventBlock(
  fs: VaultFS,
  install: string,
  event: ReadingReviewEventBlock,
): Promise<void> {
  const path = `${READING_REVIEW_DIR_BLOCK}/${readingReviewDayKeyBlock(event.at)}.${install}.jsonl`
  await changeFileBlock(path, now => addLinesBlock(now, [serializeReadingReviewLogBlock([event]).trimEnd()]), fs)
}
