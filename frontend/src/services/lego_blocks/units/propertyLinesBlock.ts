// The properties of a note as the lines they take, without reading what they say: for changing one and
// leaving the rest. No YAML library here: New Note uses this, and must not bring that into its part of the app.

/** A property with its lines, or lines between two of them (key null): a comment, an empty one. */
export interface PropertyLinesBlock { key: string | null; lines: string[] }

const KEY_LINE = /^(?:"((?:[^"\\]|\\.)*)"|'((?:[^']|'')*)'|([^\s#"'\-[\]{},&*!|>%@`?][^\n]*?|[-?][^\s][^\n]*?))[ \t]*:(?:[ \t]|$)/

/** `text` is what stands between the two lines of dashes. */
export function propertyLinesBlock(text: string): PropertyLinesBlock[] {
  const pieces: PropertyLinesBlock[] = []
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

/** Two changes of the same properties as one: each from whoever changed it, and `mine` where both did. Null when one of the texts is not a list of properties. */
export function joinPropertyLinesBlock(base: string, theirs: string, mine: string): string | null {
  const [from, their, my] = [base, theirs, mine].map(propertyLinesBlock)
  const byKey = (pieces: PropertyLinesBlock[]) => new Map(pieces.flatMap(({ key, lines }) => (key === null ? [] : [[key, lines.join('\n')] as const])))
  const known = [from, their, my].map(byKey)
  if (known.some(keys => keys.size === 0)) return null
  const [was, isThere, isHere] = known
  const theyChanged = (key: string) => isThere.get(key) !== was.get(key) && isHere.get(key) === was.get(key)
  const lines = my.flatMap(({ key, lines: kept }) => {
    if (key === null || !theyChanged(key)) return kept
    const next = isThere.get(key)
    return next === undefined ? [] : [next]
  })
  const added = [...isThere].flatMap(([key, text]) => (!isHere.has(key) && theyChanged(key) ? [text] : []))
  return [...lines, ...added].join('\n')
}

/** `note` with the properties of `header` (with its lines of dashes) that it lacks, as they were written; not those in `without`. */
export function withPropertiesOfBlock(note: string, header: string, without: ReadonlySet<string>): string {
  const inside = (text: string) => /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)?.[1] ?? null
  const [has, from] = [inside(note), inside(header)]
  if (has === null || from === null) return note
  const known = new Set(propertyLinesBlock(has).map(({ key }) => key))
  const added = propertyLinesBlock(from.replace(/\r\n/g, '\n')).flatMap(({ key, lines }) => (key === null || known.has(key) || without.has(key) ? [] : lines))
  return added.length === 0 ? note : note.replace(has, () => `${has}\n${added.join('\n')}`)
}
