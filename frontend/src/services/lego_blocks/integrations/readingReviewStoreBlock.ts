// Vault access for review events:
//
//   reading/review/YYYY-MM-DD.<install>.jsonl
//
// One small file per local day per install, the layout the reading-span log
// uses and for the same two reasons: an append rewrites a few lines rather
// than a history, and two devices never write the same file.

import { addLinesBlock, changeFileBlock } from '@/services/lego_blocks/integrations/changeFileBlock'
import { readOnceBlock } from '@/services/lego_blocks/integrations/readOnceBlock'
import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import {
  parseReadingReviewLogBlock,
  readingReviewDayKeyBlock,
  serializeReadingReviewLogBlock,
  type ReadingReviewEventBlock,
} from '@/services/lego_blocks/units/readingReviewBlock'

export const READING_REVIEW_DIR_BLOCK = 'reading/review'

const DAY_FILE_PATTERN_BLOCK = /(?:^|\/)\d{4}-\d{2}-\d{2}\.[0-9a-f]{6,}\.jsonl$/

/** A day that is over does not change: only the files that did are read at the next look. */
const dayFiles = readOnceBlock((text, path) => (DAY_FILE_PATTERN_BLOCK.test(path) ? parseReadingReviewLogBlock(text) : null))

/** Throws when the folder or a day in it cannot be read: without its answers, what was answered would come up again. */
export async function readReadingReviewEventsBlock(fs: VaultFS): Promise<ReadingReviewEventBlock[]> {
  const { values, unread } = await dayFiles.folder(fs, READING_REVIEW_DIR_BLOCK, '.jsonl')
  if (unread.length > 0) throw unread[0].error
  return values.flat()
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
