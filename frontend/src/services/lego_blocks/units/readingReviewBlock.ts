// Which highlights come back today, and when each one comes back next.
//
// Nothing about a review is stored on the mark. What is stored is a log of
// what the reader did ("kept this one on the 4th"), and the schedule is worked
// out from the log every time (docs/contracts/HIGHLIGHTS.md: review events are
// append-only, the schedule is derived). A better schedule is then a code
// change, not a migration.

export type ReadingReviewGradeBlock = 'keep' | 'less' | 'never'

export interface ReadingReviewEventBlock {
  /** `<sourceId>/<markId>` */
  key: string
  at: number
  grade: ReadingReviewGradeBlock
}

const DAY_MS_BLOCK = 86_400_000

/** Days until a mark returns, by how many times it has been kept. */
const LADDER_DAYS_BLOCK = [1, 3, 7, 16, 35, 80, 180, 365]

export const READING_REVIEW_DAILY_LIMIT_BLOCK = 10

export function readingReviewKeyBlock(sourceId: string, markId: string): string {
  return `${sourceId}/${markId}`
}

/** Local calendar day, because "today's review" is the reader's day. */
export function readingReviewDayKeyBlock(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export interface ReadingReviewStateBlock {
  /** Rungs climbed. */
  step: number
  last: number
  never: boolean
}

export function deriveReadingReviewStatesBlock(
  events: readonly ReadingReviewEventBlock[],
): Map<string, ReadingReviewStateBlock> {
  const states = new Map<string, ReadingReviewStateBlock>()
  for (const event of [...events].sort((a, b) => a.at - b.at)) {
    const state = states.get(event.key) ?? { step: 0, last: 0, never: false }
    state.last = event.at
    if (event.grade === 'never') state.never = true
    /* "Show less" is two rungs at once: the mark stays, and returns later. */
    else state.step += event.grade === 'less' ? 2 : 1
    states.set(event.key, state)
  }
  return states
}

function dueAtBlock(markAt: number, state: ReadingReviewStateBlock | undefined): number {
  if (!state) return markAt + DAY_MS_BLOCK
  const days = LADDER_DAYS_BLOCK[Math.min(state.step, LADDER_DAYS_BLOCK.length - 1)]
  return state.last + days * DAY_MS_BLOCK
}

function shuffleRankBlock(text: string): number {
  let hash = 2166136261
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 16777619)
  }
  return hash >>> 0
}

/**
 * Today's review: the marks that are due, at most the daily limit less what
 * has already been reviewed today.
 *
 * Among the due marks the order is shuffled, but the same way all day — a
 * library imported at once is all "due" together, and oldest-first would walk
 * one book front to back for weeks. A stable shuffle mixes books and still
 * shows the same list when the tab is reopened.
 */
export function dueReadingReviewsBlock(params: {
  marks: readonly { key: string; at: number }[]
  events: readonly ReadingReviewEventBlock[]
  now: number
  limit?: number
}): { due: string[]; reviewedToday: number; waiting: number } {
  const { marks, events, now } = params
  const limit = params.limit ?? READING_REVIEW_DAILY_LIMIT_BLOCK
  const states = deriveReadingReviewStatesBlock(events)
  const today = readingReviewDayKeyBlock(now)
  const reviewedToday = new Set(
    events.filter((event) => readingReviewDayKeyBlock(event.at) === today).map((event) => event.key),
  ).size

  const due = marks
    .filter((mark) => {
      const state = states.get(mark.key)
      return !state?.never && dueAtBlock(mark.at, state) <= now
    })
    .map((mark) => ({ key: mark.key, rank: shuffleRankBlock(`${today}|${mark.key}`) }))
    .sort((a, b) => a.rank - b.rank || a.key.localeCompare(b.key))
    .map((entry) => entry.key)

  const room = Math.max(0, limit - reviewedToday)
  return { due: due.slice(0, room), reviewedToday, waiting: Math.max(0, due.length - room) }
}

export function parseReadingReviewLogBlock(text: string): ReadingReviewEventBlock[] {
  const events: ReadingReviewEventBlock[] = []
  for (const line of text.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed) continue
    try {
      const event = JSON.parse(trimmed) as Partial<ReadingReviewEventBlock>
      if (typeof event.key === 'string' && typeof event.at === 'number'
        && (event.grade === 'keep' || event.grade === 'less' || event.grade === 'never')) {
        events.push({ key: event.key, at: event.at, grade: event.grade })
      }
    } catch {
      // One corrupt line does not cost the day.
    }
  }
  return events
}

export function serializeReadingReviewLogBlock(events: readonly ReadingReviewEventBlock[]): string {
  return events.length === 0 ? '' : `${events.map((event) => JSON.stringify(event)).join('\n')}\n`
}
