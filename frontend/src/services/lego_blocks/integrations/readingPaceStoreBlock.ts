import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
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

let chain: Promise<void> = Promise.resolve()

export function appendReadingPaceBlock(record: ReadingPaceRecordBlock): Promise<void> {
  const run = chain.then(async () => {
    const fs = getVaultFS()
    let prefix = ''
    for (const segment of READING_PACE_DIR.split('/')) {
      prefix = prefix ? `${prefix}/${segment}` : segment
      if (!(await fs.exists(prefix))) await fs.mkdir(prefix).catch(() => undefined)
    }
    const path = `${READING_PACE_DIR}/${readingDayKeyBlock(record.startMs)}.${getReadingInstallIdBlock()}.jsonl`
    const before = await readIfThereBlock(fs, path) ?? ''
    const lines = before.split('\n').filter(line => line.trim())
    if (lines.some(line => line.includes(`"key":${JSON.stringify(record.key)}`))) return
    await fs.write(path, [...lines, JSON.stringify(record)].join('\n') + '\n')
  })
  chain = run.catch(() => undefined)
  return run
}
