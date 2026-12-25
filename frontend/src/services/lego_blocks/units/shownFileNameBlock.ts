/** What the icon beside a name, or the open page itself, says already: a note, a drawing, a book, a PDF. */
const SAID_BY_ITS_ICON = /(?:(?:\.excalidraw)?\.md|\.excalidraw|\.epub|\.pdf)$/i

/**
 * A file's name as the iPhone and iPad show it: without an ending that says nothing new. Other endings
 * stay (`.csv`, `.py`). Only for showing: what names a file for good, such as a question before a
 * delete or a field to rename it, says the whole name.
 */
export function shownFileNameBlock(name: string): string {
  return name.replace(SAID_BY_ITS_ICON, '') || name
}

/** What was typed in a field that showed `shownFileNameBlock(name)`, as the whole new name: the ending comes back, unless it was typed too. */
export function typedFileNameBlock(typed: string, name: string): string {
  const ending = name.slice(shownFileNameBlock(name).length)
  const next = typed.trim()
  return !next || next.toLowerCase().endsWith(ending.toLowerCase()) ? next : next + ending
}

// `.md` or `.MD`, but not the `.Smith` of "Mr.Smith"
const ENDING = /(?:\.excalidraw)?\.(?:[a-z][a-z0-9]{0,9}|[A-Z][A-Z0-9]{0,9})$/

/** What was typed over a whole name, ending and all, as the new name: "Plans" over `Garden.md` is `Plans.md`, or the note
 *  would be no note any more. An ending that was typed is meant (`Plans.txt`); `v1.2` ends in a number, not in one. */
export function keptFileEndingBlock(typed: string, name: string): string {
  const next = typed.trim()
  return !next || next.startsWith('.') || ENDING.test(next) ? next : next + (/^\./.test(name) ? '' : ENDING.exec(name)?.[0] ?? '')
}
