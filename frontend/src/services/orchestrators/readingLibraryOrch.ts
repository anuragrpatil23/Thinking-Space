// Every mark in the vault, across every document, and today's review of them.
// What the Reading tab reads.
//
// This reads the mark files directly. docs/contracts/HIGHLIGHTS.md says views
// like this one should read a rebuildable IndexedDB table instead; that table
// is not built yet (TP-DA-T-189), and until it is, loading costs one folder
// listing and two or three small reads per annotated document. That is fine
// for tens of documents and is the first thing to replace when it is not.

import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { getReadingInstallIdBlock } from '@/services/lego_blocks/units/storageKeyBlock'
import {
  listReadingMarkSourceIdsBlock,
  readReadingMarkFilesBlock,
} from '@/services/lego_blocks/integrations/readingMarkStoreBlock'
import {
  appendReadingReviewEventBlock,
  readReadingReviewEventsBlock,
} from '@/services/lego_blocks/integrations/readingReviewStoreBlock'
import {
  liveReadingMarksBlock,
  mergeReadingMarkFilesBlock,
  type LiveReadingMarkBlock,
  type ReadingMarkSourceBlock,
} from '@/services/lego_blocks/units/readingMarkBlock'
import {
  dueReadingReviewsBlock,
  readingReviewKeyBlock,
  type ReadingReviewEventBlock,
  type ReadingReviewGradeBlock,
} from '@/services/lego_blocks/units/readingReviewBlock'

export { resolveReadingMarkRgbBlock as resolveReadingMarkRgbOrch } from '@/services/lego_blocks/units/pdfReadingMarkBlock'
export { unpackReadingMarkStrokeBlock as unpackReadingMarkStrokeOrch } from '@/services/lego_blocks/units/readingMarkBlock'
export type { LiveReadingMarkBlock, ReadingMarkSourceBlock, ReadingReviewGradeBlock }
export type { ReadingMarkBlock } from '@/services/lego_blocks/units/readingMarkBlock'

export interface ReadingLibrarySourceOrch {
  source: ReadingMarkSourceBlock
  marks: LiveReadingMarkBlock[]
  /** Newest change to any mark, for ordering documents by recent activity. */
  latest: number
}

export interface ReadingLibraryOrch {
  sources: ReadingLibrarySourceOrch[]
  total: number
}

const READ_BATCH_ORCH = 6

export async function loadReadingLibraryOrch(): Promise<ReadingLibraryOrch> {
  const fs = getVaultFS()
  const ids = await listReadingMarkSourceIdsBlock(fs)
  const sources: ReadingLibrarySourceOrch[] = []
  /* In small batches: on an iPad every read is a hop over the native bridge,
     and a few dozen at once is a spike nobody asked for. */
  for (let start = 0; start < ids.length; start += READ_BATCH_ORCH) {
    const batch = await Promise.all(ids.slice(start, start + READ_BATCH_ORCH).map(async (id) => {
      const files = await readReadingMarkFilesBlock(fs, id)
      if (files.length === 0) return null
      const marks = liveReadingMarksBlock(mergeReadingMarkFilesBlock(files))
      if (marks.length === 0) return null
      /* Every device writes the source; the one that touched it last has the
         freshest path. */
      let source = files[0].file.source
      let newest = -1
      for (const { file } of files) {
        for (const mark of Object.values(file.marks)) {
          if (mark.upd > newest) {
            newest = mark.upd
            source = file.source
          }
        }
      }
      return { source, marks, latest: marks.reduce((latest, entry) => Math.max(latest, entry.mark.upd), 0) }
    }))
    for (const entry of batch) if (entry) sources.push(entry)
  }
  sources.sort((a, b) => b.latest - a.latest)
  return { sources, total: sources.reduce((count, entry) => count + entry.marks.length, 0) }
}

export interface ReadingReviewItemOrch {
  key: string
  source: ReadingMarkSourceBlock
  id: string
  mark: LiveReadingMarkBlock['mark']
}

export interface ReadingReviewOrch {
  items: ReadingReviewItemOrch[]
  reviewedToday: number
  /** Due, but beyond today's limit. */
  waiting: number
}

/** A mark is worth bringing back when there is something to read in it. */
function reviewableOrch(entry: LiveReadingMarkBlock): boolean {
  const { mark } = entry
  if (mark.kind === 'ink') return (mark.strokes?.length ?? 0) > 0 && Boolean(mark.quote || mark.note)
  return mark.quote.trim().length >= 12 || Boolean(mark.note)
}

export async function loadReadingReviewOrch(
  library: ReadingLibraryOrch,
  now: number = Date.now(),
): Promise<ReadingReviewOrch> {
  let events: ReadingReviewEventBlock[] = []
  try {
    events = await readReadingReviewEventsBlock(getVaultFS())
  } catch {
    events = []
  }
  const byKey = new Map<string, ReadingReviewItemOrch>()
  for (const { source, marks } of library.sources) {
    for (const entry of marks) {
      if (!reviewableOrch(entry)) continue
      const key = readingReviewKeyBlock(source.id, entry.id)
      byKey.set(key, { key, source, id: entry.id, mark: entry.mark })
    }
  }
  const { due, reviewedToday, waiting } = dueReadingReviewsBlock({
    marks: [...byKey.values()].map((item) => ({ key: item.key, at: item.mark.at })),
    events,
    now,
  })
  return {
    items: due.map((key) => byKey.get(key)).filter((item): item is ReadingReviewItemOrch => Boolean(item)),
    reviewedToday,
    waiting,
  }
}

export async function recordReadingReviewOrch(key: string, grade: ReadingReviewGradeBlock): Promise<void> {
  await appendReadingReviewEventBlock(getVaultFS(), getReadingInstallIdBlock(), { key, at: Date.now(), grade })
}

export {
  READING_JUMP_EVENT_BLOCK as READING_JUMP_EVENT_ORCH,
  requestReadingJumpBlock as requestReadingJumpOrch,
  takeReadingJumpBlock as takeReadingJumpOrch,
} from '@/services/lego_blocks/units/readingJumpBlock'
