// A note written again after some of its properties changed: those lines are new, every other line is
// the file's own. Reading YAML and writing it out again is not that: `date: 2026-08-01` comes back as a
// moment with a time, `version: 1.10` as 1.1, `tags: work` not at all, and comments are gone.

import yaml from 'js-yaml'

import { editorLineEndingsBlock, restoreLineEndingsBlock } from '@/services/lego_blocks/units/lineEndingsBlock'
import { parseNote, stringifyNote, type YAMLNote } from '@/services/lego_blocks/units/yamlNoteBlock'

type Fields = Record<string, unknown>

/** A property with the lines it takes, or lines between two of them (key null): a comment, an empty one. */
interface Piece { key: string | null; lines: string[] }

const KEY_LINE = /^(?:"((?:[^"\\]|\\.)*)"|'((?:[^']|'')*)'|([^\s#"'\-[\]{},&*!|>%@`?][^\n]*?|[-?][^\s][^\n]*?))[ \t]*:(?:[ \t]|$)/

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const dumped = (fields: Fields) => yaml.dump(fields, { lineWidth: -1, noRefs: true, sortKeys: false, quotingType: '"' }).trimEnd()

function readFields(text: string): Fields | null {
  try {
    const fields: unknown = yaml.load(text)
    return fields && typeof fields === 'object' && !Array.isArray(fields) ? fields as Fields : null
  } catch {
    return null
  }
}

function piecesOf(text: string): Piece[] {
  const pieces: Piece[] = []
  for (const line of text.split('\n')) {
    const key = KEY_LINE.exec(line)
    if (key) {
      pieces.push({ key: key[1] ?? key[2]?.replace(/''/g, "'") ?? key[3], lines: [line] })
    } else if (line.trim() === '' || line.startsWith('#') || pieces.length === 0) {
      pieces.push({ key: null, lines: [line] })
    } else {
      // More of the property above, with the empty lines that stand inside it
      let at = pieces.length - 1
      while (at > 0 && pieces[at].key === null) at -= 1
      pieces[at].lines.push(...pieces.splice(at + 1).flatMap(piece => piece.lines), line)
    }
  }
  return pieces
}

/**
 * `text` (YAML, without its lines of dashes) with the properties that differ between `before` and
 * `after` written anew: in their own place, new ones at the end. Null when the text is written in a
 * way this does not follow.
 */
export function changedPropertiesTextBlock(text: string, before: Fields, after: Fields): string | null {
  const own = readFields(text)
  if (!own) return null
  const pieces = piecesOf(text.replace(/\n+$/, ''))
  const keys = pieces.flatMap(({ key }) => (key === null ? [] : [key]))
  if (keys.length !== Object.keys(own).length || keys.some(key => !(key in own))) return null

  const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(key => !same(before[key], after[key]))
  const isGone = (key: string) => after[key] === undefined
  const lines = pieces.flatMap(({ key, lines: kept }) => {
    if (key === null || !changed.includes(key)) return kept
    return isGone(key) ? [] : [dumped({ [key]: after[key] })]
  })
  const added = changed.filter(key => !(key in own) && !isGone(key))
  const next = [...lines, ...added.map(key => dumped({ [key]: after[key] }))].join('\n')

  // Read once more: what was not changed must say what it said
  const written = readFields(next) ?? {}
  const isWhole = Object.keys(own).every(key => changed.includes(key) || same(written[key], own[key]))
    && changed.every(key => (key in written) !== isGone(key))
  return isWhole ? next : null
}

/** `note`, made from `content` by `parseNote` and changed since, as the text to write. */
export function rewriteNoteBlock(content: string, note: YAMLNote): string {
  const text = editorLineEndingsBlock(content)
  const before = parseNote(text)
  if (!before) return stringifyNote(note)
  const head = text.slice(0, text.length - before.body.length)
  const parts = /^(\s*---[^\n]*\n)([\s\S]*?)(^---\s*)$/m.exec(head)
  if (!parts) return stringifyNote(note)
  const [, open, properties, close] = parts
  const own = readFields(properties) ?? {}
  // `parseNote` makes up what a note lacks; when it was made is made up anew each time
  const fields = { ...note.frontmatter } as Fields
  const { created_at: made } = before.frontmatter
  if (!('created_at' in own) && Math.abs(Date.parse(String(fields.created_at)) - Date.parse(made)) < 60_000) fields.created_at = made

  // A note of ours has no empty properties: one set to nothing goes. One the file has empty stays.
  for (const [key, value] of Object.entries(fields)) if (value === null && (before.frontmatter as unknown as Fields)[key] !== null) delete fields[key]

  const next = changedPropertiesTextBlock(properties, before.frontmatter as unknown as Fields, fields)
  if (next === null) return stringifyNote(note)
  const body = editorLineEndingsBlock(note.body)
  const isFirstText = !before.body && !!body
  const end = isFirstText ? `${close.trimEnd()}\n\n` : head.slice(parts.index + open.length + properties.length)
  return restoreLineEndingsBlock(content, `${open}${next ? `${next}\n` : ''}${end}${body}`)
}
