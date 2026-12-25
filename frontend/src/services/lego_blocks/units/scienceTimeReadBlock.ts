import type { ScienceTimeEdgeBlock, ScienceTimeLineBlock, ScienceTimePieceBlock } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'
import { chartWordsWidthBlock } from '@/services/lego_blocks/units/chartNamesBlock'
import type { ChartScaleBlock } from '@/services/lego_blocks/units/chartScaleBlock'

// A scientific chart over days (ScienceTimeBlock), before anything is drawn:
// the days that are written, where words keep clear of the lines, and what
// stands at the right edge. Times are in milliseconds, read in UTC.

const DAY = 86_400_000
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export interface ScienceTimeWordBlock { at: number; label: string; under?: string }

/** What two marks of a ruler keep between them. */
const ROOM = 9
/** What one name takes along the bottom. */
const NAME = 58
/** From one written month to the next. */
const monthStep = (days: number, width: number) => [1, 2, 3, 6, 12, 24, 60, 120].find(one => days / 30.44 / one <= Math.max(1, width / NAME)) ?? 120

/** The days written along the bottom, with room for each in `width` pixels: months with their year under the first and each January, else days, else years. */
export function scienceTimeWordsBlock(from: number, to: number, width: number): ScienceTimeWordBlock[] {
  const days = (to - from) / DAY
  const count = Math.max(1, width / NAME)
  if (!(days > 0)) return []
  const out: ScienceTimeWordBlock[] = []
  if (days < 75) {
    const step = [1, 2, 7, 14].find(one => days / one <= count) ?? 14
    for (let at = Math.ceil((from - DAY / 2) / DAY) * DAY + DAY / 2; at <= to; at += step * DAY) {
      const day = new Date(at)
      const month = MONTHS[day.getUTCMonth()]
      out.push({ at, label: `${month} ${day.getUTCDate()}`, under: out.length === 0 ? String(day.getUTCFullYear()) : undefined })
    }
    return out
  }
  const step = monthStep(days, width)
  const first = new Date(from)
  let month = first.getUTCFullYear() * 12 + first.getUTCMonth()
  month = Math.ceil(month / step) * step
  let year: number | null = null
  for (; ; month += step) {
    const at = Date.UTC(Math.floor(month / 12), month % 12, 1, 12)
    if (at > to) break
    if (at < from) continue
    const own = Math.floor(month / 12)
    if (step >= 12) out.push({ at, label: String(own) })
    else out.push({ at, label: MONTHS[month % 12], under: own === year ? undefined : String(own) })
    year = own
  }
  return out
}

/**
 * The marks of the ruler along the days: small ones between those that are
 * written (days, weeks counted from the first of each month, months, quarters or
 * years), as fine as leaves the eye room to part them.
 */
export function scienceTimeRulerBlock(from: number, to: number, width: number): Array<{ at: number; size: 1 | 2 | 3 }> {
  const days = (to - from) / DAY
  if (!(days > 0)) return []
  const each = width / days
  const out: Array<{ at: number; size: 1 | 2 | 3 }> = []
  const isIn = (at: number) => at >= from && at <= to
  if (days < 75) {
    const words = scienceTimeWordsBlock(from, to, width).map(one => one.at)
    const step = words.length > 1 ? Math.round((words[1] - words[0]) / DAY) : 1
    const fine = [1, 7].find(one => one * each >= ROOM && step % one === 0) ?? step
    const start = words[0] ?? from
    for (let at = start - Math.floor((start - from) / (fine * DAY)) * fine * DAY; at <= to; at += fine * DAY) out.push({ at, size: Math.round((at - start) / DAY) % step === 0 ? 3 : 1 })
    return out
  }
  const step = monthStep(days, width)
  const month = 30.44 * each
  const fine = [1, 3, 6, 12, 24, 60].find(one => one * month >= ROOM && one <= step && step % one === 0) ?? step
  const hasWeeks = 7 * each >= ROOM
  const first = new Date(from)
  for (let at = first.getUTCFullYear() * 12 + first.getUTCMonth(); ; at += 1) {
    const start = Date.UTC(Math.floor(at / 12), at % 12, 1, 12)
    if (start > to) return out
    if (at % fine === 0 && isIn(start)) out.push({ at: start, size: at % step === 0 ? 3 : hasWeeks || (step % 2 === 0 && at % (step / 2) === 0) ? 2 : 1 })
    if (hasWeeks) for (const week of [7, 14, 21]) if (isIn(start + week * DAY)) out.push({ at: start + week * DAY, size: 1 })
  }
}

/** Every time that has a point, in order: what the pointer can stand on. */
export function scienceTimesBlock(lines: readonly ScienceTimeLineBlock[]): number[] {
  const times = new Set<number>()
  for (const line of lines) for (const point of line.points) if (point.value !== null) times.add(point.at)
  return [...times].sort((a, b) => a - b)
}

/** The place in `times` nearest to `at`. */
export function scienceNearestTimeBlock(times: readonly number[], at: number): number {
  let [low, high] = [0, times.length - 1]
  while (high - low > 1) { const middle = (low + high) >> 1; if (times[middle] < at) low = middle; else high = middle }
  return Math.abs(times[low] - at) <= Math.abs(times[high] - at) ? low : high
}

/** The last amount a line has at or before a time; null before its first, after its last, and in a gap. */
export function scienceTimeValueBlock({ points, look, readsNearest }: ScienceTimeLineBlock, at: number): number | null {
  let [low, high] = [0, points.length]
  while (low < high) { const middle = (low + high) >> 1; if (points[middle].at <= at) low = middle + 1; else high = middle }
  const point = points[low - 1]
  if (!point) return null
  if (point.at === at || look === 'steps') return point.value
  const next = points[low]
  if (readsNearest && next) return at - point.at <= next.at - at ? point.value : next.value
  return null
}

/** What a line has at both ends of a stretch: its first and last known amounts in it. Null where it has not two. */
export function scienceTimeStretchBlock({ points }: Pick<ScienceTimeLineBlock, 'points'>, from: number, to: number): { from: { at: number; value: number }; to: { at: number; value: number } } | null {
  const known = points.filter((point): point is { at: number; value: number } => point.value !== null && point.at >= from && point.at <= to)
  return known.length < 2 ? null : { from: known[0], to: known[known.length - 1] }
}

/** A change in words: how much, and how much of what it was. Shares are apart by points, and nothing grows by a share of zero or less. */
export function scienceChangeWordsBlock(from: number, to: number, say: (value: number) => string): { much: string; share: string | null } {
  const sign = to > from ? '+' : to < from ? '−' : ''
  const much = `${sign}${say(Math.abs(to - from))}`
  if (much.endsWith('%')) return { much: much.replace(/%$/, ' points'), share: null }
  const share = from > 0 && to >= 0 ? Math.abs(to / from - 1) * 100 : null
  return { much, share: share === null ? null : `${sign}${share.toLocaleString('en-US', { maximumFractionDigits: share < 10 ? 1 : 0 })}%` }
}

/** "Mar 3 to Jun 2, 2026", with the first year where it is another. */
export function scienceTimeSpanBlock(from: number, to: number): string {
  const isOneYear = new Date(from).getUTCFullYear() === new Date(to).getUTCFullYear()
  return `${isOneYear ? scienceTimeDayBlock(from).replace(/, \d+$/, '') : scienceTimeDayBlock(from)} to ${scienceTimeDayBlock(to)}`
}

/** A straight line from day to day, broken where an amount is missing. Every day is in it: nothing is averaged. */
export function scienceTimePathBlock(line: ScienceTimeLineBlock, x: ChartScaleBlock, y: ChartScaleBlock): string {
  let path = ''
  let isOn = false
  for (const { at, value } of line.points) {
    if (value === null) { isOn = line.joinsGaps ? isOn : false; continue }
    const [px, py] = [x(at).toFixed(1), y(value).toFixed(1)]
    path += !isOn ? `M${px} ${py}` : line.look === 'steps' ? `H${px}V${py}` : `L${px} ${py}`
    isOn = true
  }
  return path
}

export interface ScienceTimeSpotBlock { x0: number; x1: number; y0: number; y1: number }
const isFree = (own: ScienceTimeSpotBlock, taken: readonly ScienceTimeSpotBlock[]) => taken.every(other => own.x1 < other.x0 || own.x0 > other.x1 || own.y1 < other.y0 || own.y0 > other.y1)

/** Where a dot's two lines of words stand: over it at the left, under it at the right, then the other two corners. */
export function scienceTimeDotWordsBlock(dots: ReadonlyArray<{ key: string; x: number; y: number; words: string; more?: string }>, within: ScienceTimeSpotBlock, way: readonly ScienceTimeSpotBlock[]): Array<{ key: string; x: number; y: number; anchor: 'start' | 'end'; words: string; more?: string }> {
  const taken = [...way, ...dots.map(dot => ({ x0: dot.x - 5, x1: dot.x + 5, y0: dot.y - 5, y1: dot.y + 5 }))]
  return dots.flatMap((dot) => {
    const wide = Math.max(chartWordsWidthBlock(dot.words, 13), chartWordsWidthBlock(dot.more ?? '', 12))
    const tall = dot.more ? 30 : 14
    for (const far of [0, 10, 22]) {
      for (const [side, isOver] of [[-1, true], [1, false], [1, true], [-1, false]] as const) {
        const x = dot.x + side * (10 + far / 2)
        const y0 = isOver ? dot.y - 6 - far - tall : dot.y + 5 + far
        const spot = { x0: side < 0 ? x - wide : x, x1: side < 0 ? x : x + wide, y0, y1: y0 + tall }
        if (spot.x0 < within.x0 || spot.x1 > within.x1 || spot.y0 < within.y0 || spot.y1 > within.y1 || !isFree(spot, taken)) continue
        // Clear of the next words too, or two names read as one
        taken.push({ ...spot, y0: spot.y0 - 5, y1: spot.y1 + 5 })
        return [{ key: dot.key, x, y: y0 + 11, anchor: side < 0 ? 'end' as const : 'start' as const, words: dot.words, more: dot.more }]
      }
    }
    return []
  })
}
/** What words must not lie on: the lines, as the box each short stretch of them fills. */
export function scienceTimeInTheWayBlock(lines: ReadonlyArray<Pick<ScienceTimeLineBlock, 'points'>>, x: ChartScaleBlock, y: ChartScaleBlock): ScienceTimeSpotBlock[] {
  return lines.flatMap((line) => {
    const own: ScienceTimeSpotBlock[] = []
    let last: { x: number; y: number } | null = null
    for (const { at, value } of line.points) {
      if (value === null) { last = null; continue }
      const now = { x: x(at), y: y(value) }
      const spot = own[own.length - 1]
      if (last && spot && now.x - spot.x0 < 6) { spot.x1 = now.x; spot.y0 = Math.min(spot.y0, now.y); spot.y1 = Math.max(spot.y1, now.y) }
      else if (last) {
        // A long stretch without points between is cut into short ones: a slope fills no box.
        const parts = Math.max(1, Math.ceil((now.x - last.x) / 8))
        for (let part = 0; part < parts; part += 1) {
          const [a, b] = [part / parts, (part + 1) / parts].map(share => last!.y + (now.y - last!.y) * share)
          own.push({ x0: last.x + (now.x - last.x) * (part / parts), x1: last.x + (now.x - last.x) * ((part + 1) / parts), y0: Math.min(a, b), y1: Math.max(a, b) })
        }
      } else own.push({ x0: now.x, x1: now.x, y0: now.y, y1: now.y })
      last = now
    }
    return own
  })
}

/** Where words of this width stand between two edges and lie on nothing: from the left on, or null. */
export function scienceTimeClearBlock(width: number, from: number, to: number, top: number, bottom: number, inTheWay: readonly ScienceTimeSpotBlock[]): number | null {
  if (to - from < width) return null
  const near = inTheWay.filter(spot => spot.x1 > from - 6 && spot.x0 < to + 6 && spot.y1 > top - 3 && spot.y0 < bottom + 3)
  for (let share = 0; share <= 12; share += 1) {
    const at = from + ((to - from - width) * share) / 12
    if (!near.some(spot => spot.x1 > at - 5 && spot.x0 < at + width + 5)) return at
  }
  return null
}

export interface ScienceTimeTitledBlock { key: string; words: string; more?: string; x: number; y: number }
export interface ScienceTimeLabelledBlock { key: string; words: string; x: number; y: number }

/** The words over and in the blocks: each in full, shorter, or not at all, and never on a line. */
export function scienceTimePieceWordsBlock(pieces: readonly ScienceTimePieceBlock[], x: ChartScaleBlock, y: ChartScaleBlock, lines: readonly ScienceTimeSpotBlock[]): { titles: ScienceTimeTitledBlock[]; labels: ScienceTimeLabelledBlock[] } {
  const titles: ScienceTimeTitledBlock[] = []
  const labels: ScienceTimeLabelledBlock[] = []
  const [left, right] = x.range
  for (const piece of pieces) {
    const [from, to] = [Math.max(left, x(piece.from)), Math.min(right, x(piece.to))]
    const [top, bottom] = [y(Math.max(piece.low, piece.high)), y(Math.min(piece.low, piece.high))]
    if (piece.title) {
      const base = Math.max(12, top - 9)
      for (const [words, more] of [[piece.title.words, piece.title.more], [piece.title.words], [piece.title.more]] as Array<[string | undefined, string?]>) {
        if (!words) continue
        const width = chartWordsWidthBlock(words, 12.5) + (more ? chartWordsWidthBlock(` ${more}`, 12.5) + 5 : 0)
        const at = scienceTimeClearBlock(width, from, to + 6, base - 10, base + 3, lines)
        if (at !== null) { titles.push({ key: piece.key, words, more, x: at, y: base }); break }
      }
    }
    if (piece.label && bottom - top >= 16) {
      const width = chartWordsWidthBlock(piece.label, 11.5)
      const middle = (top + bottom) / 2
      const at = scienceTimeClearBlock(width, from + 9, to - 9, middle - 6, middle + 6, lines)
      if (at !== null) labels.push({ key: piece.key, words: piece.label, x: at, y: middle + 4 })
    }
  }
  return { titles, labels }
}

/** Where the words at the right edge stand: each as near its amount as the others let it. A badge keeps its place first. */
export function scienceTimeEdgePlacesBlock(edge: readonly ScienceTimeEdgeBlock[], y: ChartScaleBlock, top: number, bottom: number): Map<string, number> {
  const half = (one: ScienceTimeEdgeBlock) => (one.isBadge ? (one.note ? 21 : 13) : one.note ? 15 : 8)
  const out = new Map<string, number>()
  const placed: Array<{ at: number; half: number }> = []
  for (const one of [...edge].sort((a, b) => Number(Boolean(b.isBadge)) - Number(Boolean(a.isBadge)))) {
    const [own, wanted] = [half(one), Math.max(top, Math.min(bottom, y(one.value)))]
    const isFree = (at: number) => at >= top - 6 && at <= bottom + 20 && placed.every(other => Math.abs(other.at - at) >= other.half + own + 1)
    let at = wanted
    for (let off = 0; off < 160; off += 1) {
      if (isFree(wanted + off)) { at = wanted + off; break }
      if (isFree(wanted - off)) { at = wanted - off; break }
    }
    placed.push({ at, half: own })
    out.set(one.key, at)
  }
  return out
}
/** Narrower than this, only the badge stands beside the picture; the other words go into it, each on its own line. */
export const SCIENCE_TIME_NARROW_BLOCK = 480
export interface ScienceTimeInsideBlock { key: string; words: string; more?: string; x: number; y: number }
/** The edge's words inside a narrow picture: over or under their height, as far right as they are clear of the lines. */
export function scienceTimeInsideWordsBlock(edge: readonly ScienceTimeEdgeBlock[], y: ChartScaleBlock, left: number, right: number, lines: readonly ScienceTimeSpotBlock[]): ScienceTimeInsideBlock[] {
  const way = [...lines]
  return edge.filter(one => !one.isBadge).flatMap((one) => {
    const at = y(one.value)
    // From the right on: the finder goes from the left, so it is asked on the picture's mirror.
    const mirror = way.map(spot => ({ ...spot, x0: left + right - spot.x1, x1: left + right - spot.x0 }))
    for (const more of one.note ? [one.note, undefined] : [undefined]) for (const base of [at - 6, at + 15]) {
      const width = chartWordsWidthBlock(one.label, 12.5) * 1.05 + (more ? chartWordsWidthBlock(more, 12.5) + 5 : 0)
      const found = scienceTimeClearBlock(width, left + 4, right - 4, base - 10, base + 3, mirror)
      if (found === null) continue
      const x = left + right - found - width
      way.push({ x0: x, x1: x + width, y0: base - 10, y1: base + 3 })
      return [{ key: one.key, words: one.label, more, x, y: base }]
    }
    return []
  })
}
export const scienceTimeEdgeWidthBlock = (edge: readonly ScienceTimeEdgeBlock[]): number =>
  (edge.length === 0 ? 0 : Math.ceil(Math.max(...edge.map(one => Math.max(chartWordsWidthBlock(one.label, 13) + (one.isBadge ? 18 : 0), one.note ? chartWordsWidthBlock(one.note, 11.5) : 0)))) + 16)

/** A day in full: "Mar 4, 2026". */
export const scienceTimeDayBlock = (at: number) => new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
