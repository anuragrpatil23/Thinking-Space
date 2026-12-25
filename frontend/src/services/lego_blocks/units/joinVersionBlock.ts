// The words of a version iCloud kept beside a note, joined into the note. What the two had in common before is not
// known, so this is not `joinEditsBlock`: nothing counts as taken away, and a line that only one of them has stays.
// See docs/contracts/DURABILITY.md.

import { buildLineDiffOpsBlock } from '@/services/lego_blocks/units/lineDiffBlock'
import { splitMarkdownFrontmatterBlock } from '@/services/lego_blocks/units/markdownFrontmatterBlock'
import { parseNoteCanvasBlock } from '@/services/lego_blocks/units/noteCanvasBlock'

const partsOf = (text: string) => {
  const header = text.slice(0, splitMarkdownFrontmatterBlock(text).frontmatterBlock.length)
  const body = text.slice(header.length)
  // When it was last saved says nothing of what is in it.
  return { header, says: header.replace(/^updated_at:.*\n?/m, '').trim(), body, fence: parseNoteCanvasBlock(body).fence }
}

const isEmpty = (line: string) => line.trim() === ''

/** What the two have between two lines they share: theirs first, and what is in both only once. */
function gapBlock(theirs: string[], mine: string[]): string[] {
  const max = Math.min(theirs.length, mine.length)
  let start = 0
  while (start < max && theirs[start] === mine[start]) start += 1
  let end = 0
  while (end < max - start && theirs[theirs.length - 1 - end] === mine[mine.length - 1 - end]) end += 1
  const [their, my] = [theirs, mine].map(lines => lines.slice(start, lines.length - end))
  const middle = () => {
    if (their.every(isEmpty)) return my
    if (my.every(isEmpty)) return their
    // The same lines, typed on in one of the two
    if (their.length === my.length && their.every((line, i) => line.startsWith(my[i]) || my[i].startsWith(line))) {
      return their.map((line, i) => (line.length > my[i].length ? line : my[i]))
    }
    // Paragraphs stay apart
    return isEmpty(mine[start - 1] ?? '-') ? [...their, '', ...my] : [...their, ...my]
  }
  return [...mine.slice(0, start), ...middle(), ...mine.slice(mine.length - end)]
}

function joinedLinesBlock(theirs: string[], mine: string[]): string[] {
  // Empty lines are everywhere and hold nothing together: by them one paragraph would land inside another.
  const [from, to] = [theirs, mine].map(lines => lines.flatMap((line, at) => (isEmpty(line) ? [] : [{ line, at }])))
  const out: string[] = []
  let [their, my] = [0, 0]
  for (const op of buildLineDiffOpsBlock(from.map(({ line }) => line), to.map(({ line }) => line))) {
    if (op.type !== 'equal') continue
    const [a, b] = [from[op.beforeIndex].at, to[op.afterIndex].at]
    out.push(...gapBlock(theirs.slice(their, a), mine.slice(my, b)), op.line)
    their = a + 1
    my = b + 1
  }
  return [...out, ...gapBlock(theirs.slice(their), mine.slice(my))]
}

/** Every line of `part`, in its order; a line that was typed on counts for the shorter one. */
function holdsAllBlock(whole: string, part: string): boolean {
  const lines = whole.split('\n')
  let at = 0
  for (const line of part.split('\n').filter(line => !isEmpty(line))) {
    while (at < lines.length && !lines[at].includes(line)) at += 1
    if (at === lines.length) return false
    at += 1
  }
  return true
}

/** The note with both texts in it, `note` itself when it has all of `version`, or null when only one of the two can
 *  be: other properties, another drawing. */
export function joinVersionBlock(note: string, version: string): string | null {
  if (note === version) return note
  if (/\r/.test(note + version)) return null
  const [here, there] = [partsOf(note), partsOf(version)]
  if (here.says !== there.says || here.fence !== there.fence) return null
  const body = joinedLinesBlock(there.body.split('\n'), here.body.split('\n')).join('\n')
  if (!holdsAllBlock(body, here.body) || !holdsAllBlock(body, there.body)) return null
  if (here.fence !== null && !body.includes(here.fence)) return null
  return here.header + body
}
