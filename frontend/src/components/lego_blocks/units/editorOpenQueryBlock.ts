import { syntaxTree } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'
import type { ViewUpdate } from '@codemirror/view'

export interface EditorOpenQueryBlock { from: number; to: number; query: string }

/** In a code block or `code` a `/`, a `[[` or a `---` is what was typed, not a command or a mark. */
export function isInMarkdownCodeBlock(state: EditorState, pos: number, side: 1 | -1 = -1): boolean {
  for (let node: { name: string; parent: unknown } | null = syntaxTree(state).resolveInner(pos, side); node; node = node.parent as typeof node) {
    if (node.name === 'FencedCode' || node.name === 'CodeBlock' || node.name === 'InlineCode') return true
  }
  return false
}

/** Detects an open `/` command query at the cursor.
 *
 *  The trigger is a `/` that is preceded by the start of the line or by
 *  whitespace. That single rule is what keeps the menu out of the way of
 *  `https://`, `docs/contracts/EDITOR.md` and `and/or` — all of which have a
 *  non-space character immediately before the slash, and all of which would
 *  otherwise pop a menu mid-word.
 *
 *  The query stops at the first space: a slash command is one word, and letting
 *  the query grow through spaces meant the menu hung around for entire
 *  sentences after a `/` that was never meant as a command. */
export function slashCommandQueryBlock(state: EditorState): EditorOpenQueryBlock | null {
  const selection = state.selection.main
  if (!selection.empty) return null

  const cursor = selection.from
  const line = state.doc.lineAt(cursor)
  const match = state.sliceDoc(line.from, cursor).match(/(?:^|\s)\/([^\s/]*)$/)
  if (!match) return null

  const from = cursor - match[1].length - 1
  return isInMarkdownCodeBlock(state, from) ? null : { from, to: cursor, query: match[1] }
}

/** The query while its `/` was typed just now, or was already open at this place. Walking the cursor
 *  over a `/word` that is in the note, or pasting one, opens nothing: the open menu takes the arrow
 *  keys and Enter, so the cursor would be stuck there and the next Enter would run a command. */
export function openSlashQueryBlock(update: ViewUpdate, openAt: number | null): EditorOpenQueryBlock | null {
  const query = slashCommandQueryBlock(update.state)
  if (!query) return null
  if (openAt !== null && update.changes.mapPos(openAt, -1) === query.from) return query
  let isTyped = false
  if (update.transactions.some(tr => tr.isUserEvent('input.type'))) {
    update.changes.iterChangedRanges((_fromA, _toA, fromB, toB) => { if (fromB <= query.from && toB > query.from) isTyped = true })
  }
  return isTyped ? query : null
}

export function wikilinkQueryBlock(state: EditorState): EditorOpenQueryBlock | null {
  const selection = state.selection.main
  if (!selection.empty) return null

  const cursor = selection.from
  const line = state.doc.lineAt(cursor)
  const match = state.sliceDoc(line.from, cursor).match(/\[\[[^[\]\n]*$/)
  if (!match) return null

  const raw = match[0].slice(2)
  if (raw.includes('|') || isInMarkdownCodeBlock(state, cursor)) return null

  const leadingWhitespace = raw.length - raw.trimStart().length
  return { from: cursor - raw.length + leadingWhitespace, to: cursor, query: raw.trim() }
}

/** The picture in a paste, unless the same thing came as text too: a spreadsheet and Word send
 *  what was copied as text, as a page and as a picture of it, and the text is what was meant. */
export function pastedPictureBlock(data: Pick<DataTransfer, 'items' | 'getData'> | null): File | null {
  if (!data?.items) return null
  if (data.getData('text/plain').trim() && data.getData('text/html').trim()) return null
  for (const item of Array.from(data.items)) {
    const file = item.kind === 'file' && item.type.startsWith('image/') ? item.getAsFile() : null
    if (file) return file
  }
  return null
}
