// Two edits of one text, made without knowing of each other, as one text: what was typed here, and what
// something else wrote meanwhile (the phone, an agent, another window). Line by line: a line only one of the
// two changed is taken from that one, and where both changed the same lines both stay, theirs first.
// See docs/contracts/DURABILITY.md.

import { frontmatterBlockToYamlText, yamlTextToFrontmatterBlock } from '@/services/lego_blocks/units/frontmatterTextBlock'
import { parseMarkdownFrontmatterBlock } from '@/services/lego_blocks/units/markdownFrontmatterBlock'
import { changedPropertiesTextBlock } from '@/services/lego_blocks/units/noteRewriteBlock'
import { buildLineDiffOpsBlock } from '@/services/lego_blocks/units/lineDiffBlock'
import { parseNoteCanvasBlock } from '@/services/lego_blocks/units/noteCanvasBlock'

/** The lines `from` to `to` (not with it) of the common text became `lines`. */
interface EditBlock { from: number; to: number; lines: string[] }

/** Above this the comparison of `lineDiffBlock` no longer looks for what moved. */
const COMPARED_AT_ONCE = 1_000_000

/** Lines that are there exactly once in both, in the same order in both: they hold the two texts together. */
function anchorsBlock(base: string[], next: string[]): [number, number][] {
  const once = (lines: string[]) => {
    const at = new Map<string, number>()
    lines.forEach((line, i) => at.set(line, at.has(line) ? -1 : i))
    return at
  }
  const inNext = once(next)
  const pairs = [...once(base)].flatMap(([line, i]): [number, number][] => {
    const other = inNext.get(line) ?? -1
    return i >= 0 && other >= 0 ? [[i, other]] : []
  }).sort((a, b) => a[0] - b[0])
  // The longest run of them that rises in both
  const ends: number[] = []
  const before: number[] = []
  pairs.forEach(([, at], n) => {
    let low = 0
    let high = ends.length
    while (low < high) {
      const middle = (low + high) >> 1
      if (pairs[ends[middle]][1] < at) low = middle + 1
      else high = middle
    }
    before[n] = low > 0 ? ends[low - 1] : -1
    ends[low] = n
  })
  const run: [number, number][] = []
  for (let n = ends[ends.length - 1] ?? -1; n >= 0; n = before[n]) run.unshift(pairs[n])
  return run
}

function editsBlock(base: string[], next: string[], offset = 0): EditBlock[] {
  let start = 0
  const max = Math.min(base.length, next.length)
  while (start < max && base[start] === next[start]) start += 1
  let end = 0
  while (end < max - start && base[base.length - 1 - end] === next[next.length - 1 - end]) end += 1
  const from = base.slice(start, base.length - end)
  const to = next.slice(start, next.length - end)
  let at = offset + start
  if (from.length * to.length > COMPARED_AT_ONCE) {
    const anchors = anchorsBlock(from, to)
    if (anchors.length === 0) return [{ from: at, to: at + from.length, lines: to }]
    const edits: EditBlock[] = []
    let last: [number, number] = [0, 0]
    for (const [i, k] of [...anchors, [from.length, to.length] as const]) {
      edits.push(...editsBlock(from.slice(last[0], i), to.slice(last[1], k), at + last[0]))
      last = [i + 1, k + 1]
    }
    return edits
  }
  const edits: EditBlock[] = []
  let open: EditBlock | null = null
  for (const op of buildLineDiffOpsBlock(from, to)) {
    if (op.type === 'equal') { open = null; at += 1; continue }
    if (!open) edits.push(open = { from: at, to: at, lines: [] })
    if (op.type === 'added') open.lines.push(op.line)
    else open.to = at += 1
  }
  return edits
}

/** What `edits` make of the common lines `from` to `to`. */
function appliedBlock(base: string[], edits: EditBlock[], from: number, to: number): string[] {
  const out: string[] = []
  let at = from
  for (const edit of edits) {
    out.push(...base.slice(at, edit.from), ...edit.lines)
    at = edit.to
  }
  return [...out, ...base.slice(at, to)]
}

const holdsBlock = (all: string[], part: string[]) => (
  all.some((_, at) => part.every((line, i) => all[at + i] === line))
)

/** Both, theirs first; what the two begin and end with only once. */
function bothBlock(theirs: string[], mine: string[]): string[] {
  if (mine.length === 0 || holdsBlock(theirs, mine)) return theirs
  if (theirs.length === 0 || holdsBlock(mine, theirs)) return mine
  // One line typed on, while the other still has it shorter
  if (theirs.length === 1 && mine.length === 1) {
    if (mine[0].startsWith(theirs[0])) return mine
    if (theirs[0].startsWith(mine[0])) return theirs
  }
  let start = 0
  while (theirs[start] === mine[start]) start += 1
  let end = 0
  const max = Math.min(theirs.length, mine.length) - start
  while (end < max && theirs[theirs.length - 1 - end] === mine[mine.length - 1 - end]) end += 1
  return [...theirs.slice(0, theirs.length - end), ...mine.slice(start)]
}

function joinLinesBlock(base: string[], theirs: string[], mine: string[]): string[] {
  const left = { theirs: editsBlock(base, theirs), mine: editsBlock(base, mine) }
  const out: string[] = []
  let at = 0
  for (;;) {
    // At the same place, lines only put in go before lines that were changed: they are no clash
    const isPutIn = (edit: EditBlock) => edit.from === edit.to
    const [first, second] = [left.theirs[0], left.mine[0]].filter(Boolean).sort((a, b) => a.from - b.from || a.to - b.to)
    if (!first) return [...out, ...base.slice(at)]
    if (isPutIn(first) && !(second && isPutIn(second) && second.from === first.from)) {
      out.push(...base.slice(at, first.from), ...first.lines)
      at = first.from
      left[first === left.mine[0] ? 'mine' : 'theirs'].shift()
      continue
    }
    // All edits that touch the same stretch, from either side
    const { from } = first
    let { to } = first
    const taken = { theirs: [] as EditBlock[], mine: [] as EditBlock[] }
    for (let grew = true; grew;) {
      grew = false
      for (const side of ['theirs', 'mine'] as const) {
        const next = left[side][0]
        if (next && (next.from < to || next.from === from)) {
          taken[side].push(next)
          left[side].shift()
          to = Math.max(to, next.to)
          grew = true
        }
      }
    }
    out.push(...base.slice(at, from))
    if (taken.mine.length === 0) out.push(...appliedBlock(base, taken.theirs, from, to))
    else if (taken.theirs.length === 0) out.push(...appliedBlock(base, taken.mine, from, to))
    else out.push(...bothBlock(appliedBlock(base, taken.theirs, from, to), appliedBlock(base, taken.mine, from, to)))
    at = to
  }
}

/** A drawing can be one of the two only. The one on screen, when both changed it. */
const oneBlock = <T,>(base: T, theirs: T, mine: T): T => (mine === base ? theirs : mine)

/** Properties at the top; without any, the whole text is the body. */
function headerBlock(text: string): string {
  return /^---\r?\n(?:[^\n]*\n)*?---\r?(?:\n|$)/.exec(text)?.[0] ?? ''
}

/** Both changed the properties: mine, with those that only they changed. Null when one of the three cannot be made out. */
function bothHeadersBlock(base: string, theirs: string, mine: string): string | null {
  if (!base || !theirs || !mine || /\r/.test(mine)) return null
  try {
    const [from, their, my] = [base, theirs, mine].map(header => parseMarkdownFrontmatterBlock(header, { asWritten: true }).frontmatter)
    const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
    const next = { ...my }
    for (const key of new Set([...Object.keys(from), ...Object.keys(their)])) if (same(my[key], from[key])) next[key] = their[key]
    const text = changedPropertiesTextBlock(frontmatterBlockToYamlText(mine), my, next)
    return text === null ? null : yamlTextToFrontmatterBlock(text)
  } catch {
    return null
  }
}

/** The time of the last save is the file's, not the page's. */
const UPDATED = /^updated_at:.*$/m
function headerJoinedBlock(base: string, theirs: string, mine: string): string {
  const time = UPDATED.exec(theirs)?.[0]
  const plain = (header: string) => header.replace(UPDATED, 'updated_at:')
  const joined = plain(mine) === plain(base) ? theirs
    : plain(theirs) === plain(base) ? mine : bothHeadersBlock(base, theirs, mine) ?? mine
  return time ? joined.replace(UPDATED, () => time) : joined
}

/** The drawing in a note counts as one line, which cannot be there twice. */
const DRAWING = '\u0000drawing'

export function joinEditsBlock(base: string, theirs: string, mine: string): string {
  const part = (text: string) => {
    const header = headerBlock(text)
    const { fence } = parseNoteCanvasBlock(text.slice(header.length))
    const body = text.slice(header.length)
    return { header, fence, lines: (fence === null ? body : body.replace(fence, () => DRAWING)).split('\n') }
  }
  const [from, their, my] = [part(base), part(theirs), part(mine)]
  const fence = oneBlock(from.fence, their.fence, my.fence)
  let isDrawn = false
  const lines = joinLinesBlock(from.lines, their.lines, my.lines).filter(line => {
    if (line !== DRAWING) return true
    const isFirst = !isDrawn && fence !== null
    isDrawn = true
    return isFirst
  })
  if (fence !== null && !isDrawn) lines.push(DRAWING, '')
  const body = lines.join('\n')
  return headerJoinedBlock(from.header, their.header, my.header) + (fence === null ? body : body.replace(DRAWING, () => fence))
}
