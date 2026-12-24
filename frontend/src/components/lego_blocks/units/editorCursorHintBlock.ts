/** The words around a click on the page as it is read. */
export interface EditorCursorHintBlock { before: string; after: string }

/** Where that click is in the text as it is written, or null: the page shows words
 *  without their marks, so this is a search, and one that may find nothing. */
export function placeOfCursorHintBlock(source: string, hint: EditorCursorHintBlock): number | null {
  const before = hint.before.trim()
  const after = hint.after.trim()
  const find = (words: string) => (words.length < 3 ? -1 : source.indexOf(words))
  let at = find(after)
  if (at < 0 && after.length >= 12) at = find(after.slice(0, 12).trim())
  if (at >= 0) return at
  at = find(before)
  return at < 0 ? null : at + before.length
}
