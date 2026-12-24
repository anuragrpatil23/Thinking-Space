import { parseNoteCanvasBlock } from '@/services/lego_blocks/units/noteCanvasBlock'

/** The words around a click on the page as it is read, or the end of what is read. */
export type EditorCursorHintBlock = { before: string; after: string } | 'end'

/** After the last words. The canvas an old note may still carry is not read, so writing goes on before it. */
function endOfTextBlock(source: string): number {
  const { fence } = parseNoteCanvasBlock(source)
  if (fence === null) return source.length
  const at = source.indexOf(fence)
  return source.slice(0, at).endsWith('\n\n') ? at - 1 : at
}

/** Where that click is in the text as it is written, or null: the page shows words
 *  without their marks, so this is a search, and one that may find nothing. */
export function placeOfCursorHintBlock(source: string, hint: EditorCursorHintBlock): number | null {
  if (hint === 'end') return endOfTextBlock(source)
  const before = hint.before.trim()
  const after = hint.after.trim()
  const find = (words: string) => (words.length < 3 ? -1 : source.indexOf(words))
  let at = find(after)
  if (at < 0 && after.length >= 12) at = find(after.slice(0, 12).trim())
  if (at >= 0) return at
  at = find(before)
  return at < 0 ? null : at + before.length
}
