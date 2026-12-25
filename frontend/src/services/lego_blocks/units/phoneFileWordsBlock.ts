// When a file was changed, in the few words a list on the phone has room for, and the heading it goes under.
import { appLocaleBlock } from './regionFormatBlock'
import { formatTabDayBlock, formatTabTimeBlock, toTabDayBlock } from './tabFormatBlock'

/** Midnight, `days` days before `now`: by the calendar, so that a day of 23 hours is a day. */
const dayStart = (now: Date, days: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - days).getTime()

/** "09:12" today, "Yesterday", "Monday" within the week, then "14 Dec", with its year when that is another. */
export function phoneFileWhenBlock(ms: number, now: Date = new Date()): string {
  if (ms >= dayStart(now, 0)) return formatTabTimeBlock(ms)
  if (ms >= dayStart(now, 1)) return 'Yesterday'
  const date = new Date(ms)
  return ms >= dayStart(now, 6) ? date.toLocaleDateString(appLocaleBlock(), { weekday: 'long' }) : formatTabDayBlock(toTabDayBlock(date), now)
}

/** "This week" for the last seven days, then the month. */
export function phoneFileHeadingBlock(ms: number, now: Date = new Date()): string {
  if (ms >= dayStart(now, 6)) return 'This week'
  const date = new Date(ms)
  return date.toLocaleDateString(appLocaleBlock(), { month: 'long', ...(date.getFullYear() !== now.getFullYear() && { year: 'numeric' }) })
}

export interface PhoneFileLineBlock {
  /** Ms. */
  changedAt: number
  /** Its first words, from the index; empty for what has none. */
  words: string
}

export interface PhoneFileGroupBlock {
  heading: string | null
  paths: string[]
  /** What Claude and other agents are told about the folder: no notes of the person's, so one short line each. */
  isForAi?: true
}

const FOR_AI = /(?:^|\/)(?:CLAUDE|AGENTS|GEMINI)(?:\.local)?\.md$/

/**
 * A folder's files as groups, the newest first. One the index does not have yet was made a moment ago and
 * stands on top. A folder with a reading map keeps the order and the headings of its map. What is written for
 * AI stands together at the end, unless the map has a place for it.
 */
export function phoneFileGroupsBlock(paths: string[], lines: ReadonlyMap<string, PhoneFileLineBlock>, sections: { heading: string; paths: string[] }[] | null, now: Date = new Date()): PhoneFileGroupBlock[] {
  const isPlaced = (path: string) => sections?.some(section => section.paths.includes(path))
  const forAi = paths.filter(path => FOR_AI.test(path) && !isPlaced(path)).sort((a, b) => a.localeCompare(b))
  const groups = groupsOfNotes(paths.filter(path => !forAi.includes(path)), lines, sections, now)
  return forAi.length > 0 ? [...groups, { heading: 'For AI', paths: forAi, isForAi: true }] : groups
}

function groupsOfNotes(paths: string[], lines: ReadonlyMap<string, PhoneFileLineBlock>, sections: { heading: string; paths: string[] }[] | null, now: Date): PhoneFileGroupBlock[] {
  if (sections) {
    const placed = new Set(sections.flatMap(section => section.paths))
    return [{ heading: null, paths: paths.filter(path => !placed.has(path)) }, ...sections].filter(group => group.paths.length > 0)
  }
  const at = (path: string) => lines.get(path)?.changedAt ?? Infinity
  const groups: PhoneFileGroupBlock[] = []
  for (const path of [...paths].sort((a, b) => (at(a) === at(b) ? a.localeCompare(b) : at(b) - at(a)))) {
    const changedAt = lines.get(path)?.changedAt
    const heading = changedAt === undefined ? null : phoneFileHeadingBlock(changedAt, now)
    const last = groups[groups.length - 1]
    if (last && last.heading === heading) last.paths.push(path)
    else groups.push({ heading, paths: [path] })
  }
  return groups
}
