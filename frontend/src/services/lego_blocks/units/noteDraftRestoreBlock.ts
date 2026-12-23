// What a note holds once an unsaved draft is restored onto its file.
// See docs/contracts/DURABILITY.md, "Restoring a draft".

import type { NoteDraftEntryBlock } from './noteDraftJournalBlock'
import { splitNoteContentExactBlock } from './noteComposerBlock'
import { restoreLineEndingsBlock } from './lineEndingsBlock'
import { appendCanvasFence, parseNoteCanvasBlock } from './noteCanvasBlock'

interface NotePartsBlock { frontmatter: string; text: string; canvas: string | null }

function notePartsBlock(content: string): NotePartsBlock {
  const { frontmatter, body } = splitNoteContentExactBlock(content.replace(/\r\n/g, '\n'))
  const { fence, bodyWithoutCanvas } = parseNoteCanvasBlock(body)
  return { frontmatter, text: bodyWithoutCanvas, canvas: fence }
}

/** The draft's lines that the note does not have: what is left after the lines
 *  both begin with and the lines both end with. `null` when the draft only
 *  *adds* to the note, so that it already holds every line of it. */
function linesOnlyInDraftBlock(note: string[], draft: string[]): string[] | null {
  const max = Math.min(note.length, draft.length)
  let start = 0
  while (start < max && note[start] === draft[start]) start += 1
  let end = 0
  while (end < max - start && note[note.length - 1 - end] === draft[draft.length - 1 - end]) end += 1
  if (start + end === note.length) return null
  return draft.slice(start, draft.length - end)
}

/** Join a draft and the text its file holds now, keeping every line of both.
 *
 *  - The draft has all of the file, and more: it is the note's next version.
 *  - The file has all of the draft: the file as it is.
 *  - Both went their own way: the file, then the draft's own lines below it.
 *
 *  `null` means they cannot be one note, because each holds its own drawing and
 *  a note has room for one. The draft then needs a note of its own. */
export function joinDraftOntoNoteBlock(draft: string, onDisk: string): string | null {
  const note = notePartsBlock(onDisk)
  const mine = notePartsBlock(draft)
  if (note.canvas && mine.canvas && note.canvas.trim() !== mine.canvas.trim()) return null

  const lead = /^\n*/.exec(note.text)![0]
  const noteText = note.text.trim()
  const mineText = mine.text.trim()
  const canvas = note.canvas ?? mine.canvas
  const build = (text: string) => {
    const body = `${lead}${text}\n`
    const joined = (note.frontmatter || mine.frontmatter) + (canvas ? appendCanvasFence(body, canvas) : body)
    return restoreLineEndingsBlock(onDisk, joined)
  }

  if (noteText.includes(mineText)) return canvas === note.canvas ? onDisk : build(noteText)
  if (mineText.includes(noteText)) return build(mineText)
  const extra = linesOnlyInDraftBlock(noteText.split('\n'), mineText.split('\n'))
  if (extra === null) return build(mineText)
  const own = extra.join('\n').trim()
  return own ? build(`${noteText}\n\n${own}`) : onDisk
}

/** Recovered tasks go after the ones waiting on screen, which keep the day and
 *  folder they were typed for; with none waiting, `target` is the draft's own. */
export function tasksWithDraftBlock(waiting: string, draft: NoteDraftEntryBlock): {
  content: string
  target: { folder: string; day: string } | null
} {
  if (waiting.trim()) return { content: `${waiting.trimEnd()}\n${draft.content}`, target: null }
  const path = /^(.+)\/(\d{4}-\d{2}-\d{2})\.md$/.exec(draft.targetPath ?? '')
  return { content: draft.content, target: path ? { folder: path[1], day: path[2] } : null }
}
