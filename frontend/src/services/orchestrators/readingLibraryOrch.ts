// Every mark in the vault, across every document, and today's review of them.
// What the Reading tab reads.
//
// This reads the mark files directly. docs/contracts/HIGHLIGHTS.md says views
// like this one should read a rebuildable IndexedDB table instead; that table
// is not built yet (TP-DA-T-189), and until it is, loading costs one folder
// listing per annotated document, and a read of each file that changed since
// the last look. That is fine for tens of documents and is the first thing to
// replace when it is not.

import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { createThought } from '@/services/orchestrators/thoughtsOrch'
import {
  READING_THOUGHT_FOLDER_BLOCK,
  readingThoughtBodyBlock,
  readingThoughtFilenameBlock,
  readingThoughtTitleBlock,
} from '@/services/lego_blocks/units/readingThoughtBlock'
import { getReadingInstallIdBlock } from '@/services/lego_blocks/units/storageKeyBlock'
import {
  listReadingMarkSourceIdsBlock,
  lookAtReadingMarkFilesBlock,
} from '@/services/lego_blocks/integrations/readingMarkStoreBlock'
import {
  appendReadingReviewEventBlock,
  readReadingReviewEventsBlock,
} from '@/services/lego_blocks/integrations/readingReviewStoreBlock'
import {
  formerReadingSourceIdsBlock,
  freshestReadingSourceBlock,
  liveReadingMarksBlock,
  mergeReadingMarkFilesBlock,
  type LiveReadingMarkBlock,
  type ReadingMarkSourceBlock,
} from '@/services/lego_blocks/units/readingMarkBlock'
import {
  dueReadingReviewsBlock,
  readingReviewKeyBlock,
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
  /** Documents of which some highlights could not be read just now: the list and the total are without them. */
  unread: number
}

const READ_BATCH_ORCH = 6

export async function loadReadingLibraryOrch(): Promise<ReadingLibraryOrch> {
  const fs = getVaultFS()
  const ids = await listReadingMarkSourceIdsBlock(fs)
  const sources: ReadingLibrarySourceOrch[] = []
  let unread = 0
  /* In small batches: on an iPad every read is a hop over the native bridge,
     and a few dozen at once is a spike nobody asked for. */
  for (let start = 0; start < ids.length; start += READ_BATCH_ORCH) {
    const batch = await Promise.all(ids.slice(start, start + READ_BATCH_ORCH).map(async (id) => {
      const { files, unread: missed } = await lookAtReadingMarkFilesBlock(fs, id)
      if (missed > 0) unread += 1
      if (files.length === 0) return null
      const marks = liveReadingMarksBlock(mergeReadingMarkFilesBlock(files))
      if (marks.length === 0) return null
      const freshest = freshestReadingSourceBlock(files) ?? files[0].file.source
      const source = { ...freshest, was: formerReadingSourceIdsBlock(files, freshest.id) }
      return { source, marks, latest: marks.reduce((latest, entry) => Math.max(latest, entry.mark.upd), 0) }
    }))
    for (const entry of batch) if (entry) sources.push(entry)
  }
  sources.sort((a, b) => b.latest - a.latest)
  return { sources, total: sources.reduce((count, entry) => count + entry.marks.length, 0), unread }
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
  const answers = await readReadingReviewEventsBlock(getVaultFS())
  /* An answer given while the document had another id is an answer. */
  const idNow = new Map(library.sources.flatMap(({ source }) => (source.was ?? []).map((former) => [former, source.id] as const)))
  const events = answers.map((event) => {
    const at = event.key.lastIndexOf('/')
    const id = idNow.get(event.key.slice(0, at))
    return id ? { ...event, key: readingReviewKeyBlock(id, event.key.slice(at + 1)) } : event
  })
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
  peekReadingJumpBlock as peekReadingJumpOrch,
  requestReadingJumpBlock as requestReadingJumpOrch,
  takeReadingJumpBlock as takeReadingJumpOrch,
} from '@/services/lego_blocks/units/readingJumpBlock'

/**
 * Turn a highlight into a note in `thoughts/`: the passage quoted, its source
 * linked, the reader's note carried over, and `highlight: <sourceId>/<markId>`
 * in the frontmatter so the note knows what it came from. Returns the note's
 * path.
 *
 * Making a second thought from the same highlight makes a second note; nothing
 * here looks for an earlier one (that needs the marks index, TP-DA-T-189).
 */
export async function createThoughtFromReadingMarkOrch(
  source: ReadingMarkSourceBlock,
  id: string,
  mark: LiveReadingMarkBlock['mark'],
): Promise<string> {
  const fs = getVaultFS()
  const now = new Date()
  let filename = readingThoughtFilenameBlock(mark, now)
  for (let attempt = 1; attempt < 50 && await fs.exists(`${READING_THOUGHT_FOLDER_BLOCK}/${filename}`); attempt += 1) {
    filename = readingThoughtFilenameBlock(mark, now, attempt)
  }
  const { output_path } = await createThought({
    folder_path: READING_THOUGHT_FOLDER_BLOCK,
    filename,
    title: readingThoughtTitleBlock(mark, source),
    content: readingThoughtBodyBlock(mark, source),
    date_header: false,
    emotions: [],
    tags: ['highlight'],
    extra_frontmatter: { highlight: readingReviewKeyBlock(source.id, id) },
  })
  return output_path
}
