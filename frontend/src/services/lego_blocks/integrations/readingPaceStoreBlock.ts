import { addLinesBlock, changeFileBlock } from '@/services/lego_blocks/integrations/changeFileBlock'
import { readingDayKeyBlock } from '@/services/lego_blocks/integrations/thinkingspaceReadingBlock'
import { getReadingInstallIdBlock } from '@/services/lego_blocks/units/storageKeyBlock'

// A measured reading pace, kept in the vault: `reading/pace/<day>.<install>.jsonl`,
// one line per baseline, so the pace over weeks can be read back and charted.
// One file per day and install, as the reading spans are kept, so two devices
// never write the same file.

export interface ReadingPaceRecordBlock {
  kind: 'baseline'
  /** `baseline|<filePath>|<startMs>` */
  key: string
  source: 'reading-pdf' | 'reading-epub' | 'reading-md'
  filePath: string
  title: string
  method: 'measured'
  startMs: number
  endMs: number
  /** Time read, ms: the timed stretch, not the time spent marking its end. */
  activeMs: number
  words: number
  wpm: number
  /** The reader's own line on what they read, when they gave one. */
  summary?: string
  recordedAt: number
}

export const READING_PACE_DIR = 'reading/pace'

export function appendReadingPaceBlock(record: ReadingPaceRecordBlock): Promise<void> {
  const path = `${READING_PACE_DIR}/${readingDayKeyBlock(record.startMs)}.${getReadingInstallIdBlock()}.jsonl`
  return changeFileBlock(path, now => (now?.includes(`"key":${JSON.stringify(record.key)}`) ? null : addLinesBlock(now, [JSON.stringify(record)])))
}
