import { foldWorkMixDayBlock, type WorkMixCellBlock } from '@/services/lego_blocks/units/aiActivityWorkMixBlock'
import { isoDayLocalBlock, mondayOfBlock, MONTH_SHORT_BLOCK } from '@/services/lego_blocks/units/localDateBlock'
import type { ProjectKindBlock } from '@/services/lego_blocks/units/projectKindBlock'
import type { WorkedSpanBlock } from '@/services/lego_blocks/units/workedSpansBlock'

// The AI activity heatmap without its drawing: which days stand in which
// column, how strong each one is, where a month begins, and how large a day is.
//
// A column is a week (Monday first), or in a strip a single day. Everything
// laid over the grid works from the columns, so both layouts share it.

/** What the heatmap reads of a day (an ActivityDay has more). */
export interface HeatmapDayBlock {
  totalMsgs: number
  byProject: Record<string, number>
  byChainProject?: Record<string, number>
  byChainProjectDurationMs: Record<string, number>
  spansByProject?: Record<string, readonly WorkedSpanBlock[]>
}

export interface HeatmapCellBlock {
  date: string
  msgs: number
  /** Messages against the busiest day of the whole range, 0 to 1. */
  intensity: number
  /** The project the day is coloured by: the one picked, else the one with the most time. */
  topProject: string | null
  /** The day by kind of work; null while the grid is not showing that. */
  workMix: WorkMixCellBlock | null
}

/** The kinds of work with hours on a day, most first: also those the rings leave out. */
export function workMixHoursBlock(mix: WorkMixCellBlock): [Exclude<ProjectKindBlock, ''>, number][] {
  return (Object.entries(mix.hoursByKind) as [Exclude<ProjectKindBlock, ''>, number][])
    .filter(([, hours]) => hours > 0)
    .sort((a, b) => b[1] - a[1])
}

const localDate = (iso: string) => new Date(iso + 'T00:00:00')

// ── The strip: a fortnight or less, one day a column ─────────────────────────

/** Room inside the scroller, each side, for the selected day's ring, which is
 *  drawn outside its cell and would be cut off at the first and last day. */
const STRIP_EDGE_PAD_PX = 11
/** Days shown past the end of a strip too long to centre. All on the trailing
 *  side: the range ends on today, and only trailing days move today off the
 *  right edge. */
const STRIP_TRAIL_PAD_DAYS = 4
/** A strip of a week or less puts its last day, today, in the middle: this many
 *  days before it and the same number of dimmed ones after. Five a side costs
 *  the 7-day range its oldest cell: with all seven, today sat one right of
 *  centre, and a row that is nearly symmetric reads as a mistake. The hidden
 *  day still counts in every total. Centring a fortnight would hide most of it. */
const STRIP_CENTER_SIDE_DAYS = 5
const STRIP_CENTER_MAX_RANGE_DAYS = 7
const STRIP_CELL_MIN_PX = 36
const STRIP_CELL_MAX_PX = 44
const STRIP_CELL_GAP_MIN = 14
/** Width past the largest cell goes into the gaps, so a short strip in a wide
 *  card spreads. Capped: past this the days stop reading as one row. */
const STRIP_CELL_GAP_MAX = 40
/** Gap as a share of the cell, for when there is no room for the largest cell.
 *  Sizing the cells first and giving the gaps the rest closed the row up into a
 *  solid block on a narrow card; this way both shrink together. */
const STRIP_GAP_RATIO = 0.55

const stripRoom = (containerWidth: number) => containerWidth - 2 * STRIP_EDGE_PAD_PX - 2

function stripDays(startIso: string, endIso: string, containerWidth: number): { first: Date; last: Date } {
  const start = localDate(startIso)
  const end = localDate(endIso)
  const rangeDays = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1
  const last = new Date(end)
  if (rangeDays > STRIP_CENTER_MAX_RANGE_DAYS) {
    last.setDate(last.getDate() + STRIP_TRAIL_PAD_DAYS)
    return { first: start, last }
  }
  // Fewer days a side on a narrow card, so a phone gets seven with today in the
  // middle, not eleven that scroll today off to one edge. 0: not measured yet.
  const daysThatFit = (stripRoom(containerWidth) + STRIP_CELL_GAP_MIN) / (STRIP_CELL_MIN_PX + STRIP_CELL_GAP_MIN)
  const sideFit = containerWidth > 0 ? Math.max(1, Math.floor((daysThatFit - 1) / 2)) : STRIP_CENTER_SIDE_DAYS
  const side = Math.min(rangeDays - 1, STRIP_CENTER_SIDE_DAYS, sideFit)
  const first = new Date(end)
  first.setDate(first.getDate() - side)
  last.setDate(last.getDate() + side)
  return { first, last }
}

/** Size and gap of a strip's days, so that the row spans the card. */
export function stripCellSizeBlock(dayCount: number, containerWidth: number): { cellPx: number; cellGap: number } {
  if (dayCount === 0 || containerWidth <= 0) return { cellPx: STRIP_CELL_MAX_PX, cellGap: STRIP_CELL_GAP_MIN }
  const room = stripRoom(containerWidth)
  // n cells and n - 1 gaps, each gap its share of a cell, fill the room.
  const even = Math.floor(room / (dayCount + STRIP_GAP_RATIO * (dayCount - 1)))
  const cellPx = Math.max(STRIP_CELL_MIN_PX, Math.min(STRIP_CELL_MAX_PX, even))
  const left = dayCount > 1 ? Math.floor((room - dayCount * cellPx) / (dayCount - 1)) : 0
  return { cellPx, cellGap: Math.max(STRIP_CELL_GAP_MIN, Math.min(STRIP_CELL_GAP_MAX, left)) }
}

// ── The days ─────────────────────────────────────────────────────────────────

/** The project with the most time on the day, so a long session outranks a
 *  chattier short one; by messages where no time is known. Noise buckets
 *  ("[auto-commit]") never colour a day. */
function topProjectOf(day: HeatmapDayBlock, messages: Record<string, number>): string | null {
  const durations = day.byChainProjectDurationMs
  let top: string | null = null
  let topScore = 0
  for (const [name, score] of Object.entries(Object.keys(durations).length > 0 ? durations : messages)) {
    if (score <= topScore || (name.startsWith('[') && name.endsWith(']'))) continue
    top = name
    topScore = score
  }
  return top
}

/** Only one project's hours, so picking a project narrows the rings to it. */
function narrowDurations(durations: Record<string, number> | undefined, project: string | null): Record<string, number> | undefined {
  if (!project || !durations) return durations
  return durations[project] == null ? {} : { [project]: durations[project] }
}

/**
 * Every column of the range; the card scrolls, nothing is clipped, so the grid
 * begins where the trend chart below it does.
 */
export function heatmapColumnsBlock({ dayMap, startIso, endIso, todayIso, strip, containerWidth, filterProject, workMix }: {
  dayMap: ReadonlyMap<string, HeatmapDayBlock>
  startIso: string
  endIso: string
  todayIso: string
  strip: boolean
  /** Read for a strip only. */
  containerWidth: number
  filterProject: string | null
  /** Set to fold each day by kind of work. */
  workMix: { kindByProject: Record<string, ProjectKindBlock>; poolHours: number } | null
}): HeatmapCellBlock[][] {
  // The grid runs on to the end of this month, muted, to pace against the days
  // to come; the strip a few days past its end, so that today is not its edge.
  let first: Date
  let last: Date
  if (strip) {
    ({ first, last } = stripDays(startIso, endIso, containerWidth))
  } else {
    const today = localDate(todayIso)
    const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0)
    first = mondayOfBlock(localDate(startIso))
    last = localDate(endIso)
    if (monthEnd > last) last = monthEnd
  }

  const cells: HeatmapCellBlock[] = []
  const cursor = new Date(first)
  while (cursor <= last || (!strip && cursor.getDay() !== 1)) {
    const date = isoDayLocalBlock(cursor)
    const day = dayMap.get(date)
    const messages = day ? day.byChainProject ?? day.byProject : {}
    cells.push({
      date,
      msgs: !day ? 0 : filterProject ? messages[filterProject] ?? 0 : day.totalMsgs,
      intensity: 0,
      topProject: !day ? null : filterProject ?? topProjectOf(day, messages),
      // Against the person's own pool of hours, not the range, so a day's marks stay the same in every range.
      workMix: workMix && foldWorkMixDayBlock(narrowDurations(day?.byChainProjectDurationMs, filterProject), workMix.kindByProject, workMix.poolHours, day?.spansByProject),
    })
    cursor.setDate(cursor.getDate() + 1)
    if (cells.length > 530 * 7) break // ten years: a stop for a range that makes no sense
  }

  const busiest = cells.reduce((most, cell) => Math.max(most, cell.msgs), 0)
  if (busiest > 0) for (const cell of cells) cell.intensity = cell.msgs / busiest

  const perColumn = strip ? 1 : 7
  const columns: HeatmapCellBlock[][] = []
  for (let i = 0; i < cells.length; i += perColumn) columns.push(cells.slice(i, i + perColumn))
  return columns
}

// ── Months ───────────────────────────────────────────────────────────────────

export interface HeatmapMonthBlock {
  /** The first column holding a day of this month, not the first whose Monday
   *  does: a week shared by two months belongs to the one that begins in it. */
  col: number
  year: number
  month: number
  /** Null where the label would run into the one before it. */
  label: string | null
}

export function heatmapMonthsBlock(columns: HeatmapCellBlock[][]): HeatmapMonthBlock[] {
  const months: HeatmapMonthBlock[] = []
  let lastMonth = -1
  let lastLabelCol = -Infinity
  columns.forEach((column, col) => {
    const firstNew = column.map(cell => localDate(cell.date)).find(date => date.getMonth() !== lastMonth)
    if (!firstNew) return
    const month = firstNew.getMonth()
    const year = firstNew.getFullYear()
    lastMonth = month
    // A label is wider than one column.
    const fits = col - lastLabelCol >= 2
    if (fits) lastLabelCol = col
    const name = month === 0 ? `${MONTH_SHORT_BLOCK[0]} ’${String(year).slice(2)}` : MONTH_SHORT_BLOCK[month]
    months.push({ col, year, month, label: fits ? name : null })
  })
  return months
}

// ── Sets: the month in threes, from the 1st ──────────────────────────────────

export function isLastDayOfSetBlock(iso: string): boolean {
  const date = localDate(iso)
  const day = date.getDate()
  return day % 3 === 0 || day === new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
}

function currentSetDates(todayIso: string): string[] {
  const month = todayIso.slice(0, 8)
  const first = Math.floor((localDate(todayIso).getDate() - 1) / 3) * 3 + 1
  const dates: string[] = []
  for (let day = first; day < first + 3; day++) {
    const iso = `${month}${String(day).padStart(2, '0')}`
    dates.push(iso)
    if (isLastDayOfSetBlock(iso)) break
  }
  return dates
}

export interface HeatmapBoxBlock { col: number; colSpan: number; topRow: number; bottomRow: number }

/** The boxes around today's set: one, or two where it runs over from Sunday to Monday. */
export function currentSetBoxesBlock(columns: HeatmapCellBlock[][], todayIso: string, strip: boolean, selectedDate: string | null): HeatmapBoxBlock[] {
  const dates = currentSetDates(todayIso)
  // In a strip the selected day has a ring of its own, and the day's arcs: a
  // third outline around both is one too many.
  if (strip && selectedDate && dates.includes(selectedDate)) return []
  const boxes: HeatmapBoxBlock[] = []
  columns.forEach((column, col) => {
    const rows = column.flatMap((cell, row) => (dates.includes(cell.date) ? [row] : []))
    if (rows.length === 0) return
    const previous = boxes[boxes.length - 1]
    // A strip's set runs across columns and is still one set.
    if (strip && previous && previous.col + previous.colSpan === col) previous.colSpan += 1
    else boxes.push({ col, colSpan: 1, topRow: rows[0], bottomRow: rows[rows.length - 1] })
  })
  return boxes
}
