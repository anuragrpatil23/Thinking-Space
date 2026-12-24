import type { SciencePartBlock, SciencePartsBlock, ScienceShareBlock, ScienceWholeBlock } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'
import { chartShareIntervalBlock, type ChartEstimateBlock } from '@/services/lego_blocks/units/chartStatsBlock'

// The parts of a whole: which colour each has, which shares are written under
// a bar, and where the bars stand, over as many lines as the width takes.

/** Shares of fewer than this say little: they are faint. */
export const SCIENCE_FEW_BLOCK = 20

export interface ScienceHueOfPartBlock { color: string; isStriped: boolean }

/** A colour for each group of parts, strong then light; grey for what is quiet, stripes for what is left out. */
export function sciencePartHuesBlock(parts: readonly SciencePartBlock[]): Map<string, ScienceHueOfPartBlock> {
  const families: string[] = []
  const met = new Map<string, number>()
  return new Map(parts.map((part): [string, ScienceHueOfPartBlock] => {
    if (part.isLeftOut) return [part.key, { color: 'var(--science-stripe)', isStriped: true }]
    if (part.isQuiet) return [part.key, { color: 'var(--science-base-soft)', isStriped: false }]
    const family = part.group ?? `#${part.key}`
    if (!families.includes(family)) families.push(family)
    const before = met.get(family) ?? 0
    met.set(family, before + 1)
    const place = families.indexOf(family)
    return [part.key, { color: `var(--science-${(place % 3) + 1}${before > 0 || place > 2 ? '-soft' : ''})`, isStriped: false }]
  }))
}

/** The shares under each bar: those asked for, or the first part of each group, or the first part of the whole. */
export function scienceSharesBlock({ parts, shares }: Pick<SciencePartsBlock, 'parts' | 'shares'>): readonly ScienceShareBlock[] {
  if (shares) return shares
  const counted = parts.filter(part => !part.isLeftOut)
  const groups = [...new Set(counted.flatMap(part => (part.group ? [part.group] : [])))]
    .map(group => ({ group, own: counted.filter(part => part.group === group) }))
    .filter(one => one.own.length > 1)
  if (groups.length > 0) return groups.map(({ group, own }) => ({ name: group, part: own[0].key, of: own.map(part => part.key) }))
  return counted.length > 0 ? [{ name: counted[0].name, part: counted[0].key }] : []
}

const amount = (whole: ScienceWholeBlock, key: string) => Math.max(0, whole.parts[key] ?? 0)

export interface ScienceReadWholeBlock {
  whole: ScienceWholeBlock
  /** Never less than its parts together. */
  size: number
  rest: number
  /** From where to where each part goes, counted from the bottom. */
  filled: Array<{ part: SciencePartBlock; from: number; value: number }>
  /** One for each share asked for; null where there is nothing to take it of. */
  shares: Array<{ hits: number; of: number; estimate: ChartEstimateBlock } | null>
}

export function scienceReadWholesBlock(props: Pick<SciencePartsBlock, 'parts' | 'shares' | 'wholes'>): ScienceReadWholeBlock[] {
  const shares = scienceSharesBlock(props)
  // What is left out stands at the top, as far as it can be from what counts.
  const counted = props.parts.filter(part => !part.isLeftOut)
  const leftOut = props.parts.filter(part => part.isLeftOut)
  return props.wholes.map((whole) => {
    const together = props.parts.reduce((sum, part) => sum + amount(whole, part.key), 0)
    const size = Math.max(whole.whole, together)
    const filled: ScienceReadWholeBlock['filled'] = []
    let from = 0
    for (const part of counted) { const value = amount(whole, part.key); filled.push({ part, from, value }); from += value }
    from = size - leftOut.reduce((sum, part) => sum + amount(whole, part.key), 0)
    for (const part of leftOut) { const value = amount(whole, part.key); filled.push({ part, from, value }); from += value }
    return {
      whole, size, rest: size - together, filled,
      shares: shares.map((share) => {
        const hits = amount(whole, share.part)
        const of = share.of ? share.of.reduce((sum, key) => sum + amount(whole, key), 0) : size
        return of > 0 ? { hits, of, estimate: chartShareIntervalBlock(hits, of) } : null
      }),
    }
  })
}

const LETTER = 6.3
const LONGEST = 11
const cut = (word: string) => (word.length > LONGEST ? `${word.slice(0, LONGEST - 1)}…` : word)
const wordsOf = (name: string) => name.split(/\s+/).map(cut)

/**
 * The names under a row of bars, over whole words, with room for so many
 * letters each. Filled from the end ("12 / to 1"), and names of as many words
 * break at the same one, so that they read across.
 */
export function scienceNameLinesBlock(names: readonly string[], letters: readonly number[]): string[][] {
  const words = names.map(wordsOf)
  const fits = words.map((own, at) => {
    const starts: number[] = []
    let length = Infinity
    for (let word = own.length - 1; word >= 0; word -= 1) {
      if (length + 1 + own[word].length <= letters[at]) { starts[0] = word; length += 1 + own[word].length } else { starts.unshift(word); length = own[word].length }
    }
    return starts
  })
  return words.map((own) => {
    const starts = fits.filter((_, at) => words[at].length === own.length).reduce((most, one) => (one.length > most.length ? one : most))
    const lines = starts.map((from, at) => own.slice(from, starts[at + 1]).join(' '))
    return lines.length > 3 ? [...lines.slice(0, 2), `${lines[2]}…`] : lines
  })
}

export interface ScienceStandingBarBlock { read: ScienceReadWholeBlock; x: number; name: string[]; slot: number }
export interface ScienceStandingGroupBlock { name?: string; from: number; to: number; bars: ScienceStandingBarBlock[] }
/** One row of bars on one axis. Its names stand under it only when no other panel of the same bars follows. */
export interface ScienceStandingRowBlock { panel?: string; groups: ScienceStandingGroupBlock[]; hasNames: boolean }

const LEAST = 32
const MOST = 60
const BETWEEN = 22
const APART = 0.45

/**
 * Where every bar stands. All bars are equally wide; a bar with a long word in
 * its name has more room. Groups that do not fit go to a next line, and there
 * the panels stand under each other again, so that the same bars always do.
 */
export function scienceStandingBarsBlock(reads: readonly ScienceReadWholeBlock[], left: number, right: number): { rows: ScienceStandingRowBlock[]; width: number } {
  const room = right - left - 8
  const panels = [...new Set(reads.map(one => one.whole.panel))]
  const of = (name: string) => Math.max(LEAST, ...wordsOf(name).map(word => word.length * 6 + 3))
  interface Slot { name: string; isApart: boolean; least: number }
  interface Bunch { group?: string; slots: Slot[] }
  // The same groups and names in every panel, in the order first met.
  const bunches: Bunch[] = []
  for (const group of new Set(reads.map(one => one.whole.group))) {
    const own = reads.filter(one => one.whole.group === group)
    const slots = [...new Set(own.map(one => one.whole.name))].map(name => ({ name, isApart: own.some(one => one.whole.name === name && one.whole.isBaseline), least: of(name) }))
    let bunch: Bunch = { group, slots: [] }
    let used = 0
    for (const slot of slots) {
      if (bunch.slots.length > 0 && used + slot.least > room) { bunches.push(bunch); bunch = { group, slots: [] }; used = 0 }
      bunch.slots.push(slot)
      used += slot.least * (slot.isApart ? 1 + APART : 1)
    }
    bunches.push(bunch)
  }
  const widthOf = (bunch: Bunch, step: number) => bunch.slots.reduce((sum, slot, at) => sum + Math.max(step, slot.least) + (slot.isApart && at < bunch.slots.length - 1 ? step * APART : 0), 0)
  const lineOf = (line: Bunch[], step: number) => line.reduce((sum, bunch) => sum + widthOf(bunch, step), 0) + (line.length - 1) * BETWEEN
  const lines: Bunch[][] = []
  for (const bunch of bunches) {
    const last = lines[lines.length - 1]
    if (last && lineOf([...last, bunch], LEAST) <= room) last.push(bunch)
    else lines.push([bunch])
  }
  // As wide as the fullest line lets them be.
  let step = LEAST
  while (step < MOST && lines.every(line => lineOf(line, step + 1) <= room)) step += 1
  const rows = lines.flatMap(line => panels.map((panel, at): ScienceStandingRowBlock => {
    // One line stands in the middle; several begin at the same edge.
    let x = left + (lines.length > 1 ? 4 : Math.max(0, (room - lineOf(line, step)) / 2))
    const groups = line.map((bunch): ScienceStandingGroupBlock => {
      const from = x
      const names = scienceNameLinesBlock(bunch.slots.map(slot => slot.name), bunch.slots.map(slot => Math.floor((Math.max(step, slot.least) - 2) / 6)))
      const bars = bunch.slots.flatMap((slot, place): ScienceStandingBarBlock[] => {
        const own = Math.max(step, slot.least)
        const middle = x + own / 2
        x += own + (slot.isApart && place < bunch.slots.length - 1 ? step * APART : 0)
        const read = reads.find(one => one.whole.panel === panel && one.whole.group === bunch.group && one.whole.name === slot.name)
        return read ? [{ read, x: middle, slot: own, name: names[place] }] : []
      })
      const to = x
      x += BETWEEN
      return { name: bunch.group, from, to, bars }
    })
    return { panel, groups: groups.filter(group => group.bars.length > 0), hasNames: at === panels.length - 1 }
  })).filter(row => row.groups.length > 0)
  // A panel without the last line's groups leaves the names to the one that is there.
  rows.forEach((row, at) => { if (!rows[at + 1] || rows[at + 1].panel === panels[0]) row.hasNames = true })
  return { rows, width: Math.min(46, step * 0.86) }
}

export interface ScienceKeyWordBlock { x: number; line: number; words: string; part?: string; isRest?: boolean }
/** What each colour is, in lines that fit: the group's words, then its parts. */
export function sciencePartsKeyBlock(parts: readonly SciencePartBlock[], rest: string | undefined, width: number): { words: ScienceKeyWordBlock[]; lines: number } {
  const groups: Array<{ head?: string; of: Array<{ words: string; part?: string; isRest?: boolean }> }> = []
  for (const part of parts) {
    const head = part.isLeftOut ? part.group ?? 'Left out' : part.group
    const own = groups.find(group => group.head === head)
    if (own) own.of.push({ words: part.name, part: part.key })
    else groups.push({ head, of: [{ words: part.name, part: part.key }] })
  }
  if (rest) {
    const out = groups.find(group => group.head === 'Left out')
    if (out) out.of.unshift({ words: rest, isRest: true })
    else groups.push({ head: undefined, of: [{ words: rest, isRest: true }] })
  }
  const words: ScienceKeyWordBlock[] = []
  const ends: number[] = [0]
  let x = 0
  let line = 0
  const put = (word: Omit<ScienceKeyWordBlock, 'x' | 'line'>, wide: number, needs = wide) => {
    if (x > 0 && x + needs > width) { line += 1; x = 0 }
    words.push({ ...word, x, line })
    x += wide
    ends[line] = x - 14
  }
  // A group stays on one line where it can; where it cannot, its words stand over its parts, and all begin at the left.
  let isLoose = false
  for (const group of groups) {
    const head = group.head ? group.head.length * 6.9 + 12 : 0
    const whole = head + group.of.reduce((sum, one) => sum + one.words.length * LETTER + 31, 0)
    const isBroken = whole > width + 14
    if (isBroken) isLoose = true
    if (group.head) put({ words: group.head }, head, isBroken ? width : whole)
    if (group.head && isBroken) x = width
    group.of.forEach((one, at) => { const own = one.words.length * LETTER + 31; put(one, own, at === 0 && !group.head && !isBroken ? whole : own) })
    x += 16
  }
  return { words: words.map(word => ({ ...word, x: isLoose ? word.x : word.x + Math.max(0, (width - ends[word.line]) / 2) })), lines: line + 1 }
}
