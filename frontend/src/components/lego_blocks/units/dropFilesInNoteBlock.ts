import type { EditorView } from '@codemirror/view'
import { storeBesideNoteBlock } from '@/components/lego_blocks/units/pastePictureBlock'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'

/** A file goes through the page's memory once whole, and iOS ends a page that takes too much (IOS-MEMORY.md). */
const LARGEST_BYTES = 100 * 1024 * 1024

const isText = (file: File): boolean => file.type.startsWith('text/') || /\.(md|txt|csv)$/i.test(file.name)

/** Files dropped on a note that are to stay files. Text goes in as text, which the editor does by itself. */
export function droppedFilesBlock(data: Pick<DataTransfer, 'files'> | null): File[] {
  const files = Array.from(data?.files ?? [])
  return files.every(isText) ? [] : files
}

/** Its own name, without what a link or a path would read as something else. */
export function droppedNameBlock(name: string): string {
  const clean = name.replace(/[[\]|#^\\/:]/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+/, '').trim()
  return clean || 'file'
}

/** Keeps each file in `assets/` beside the note and puts a link to it where it was dropped: a picture shows, the rest opens. */
export async function dropFilesInNoteBlock(files: File[], view: EditorView, notePath: string, at: number): Promise<void> {
  if (!notePath) return
  view.dispatch({ selection: { anchor: at } })
  for (const file of files) {
    if (file.size > LARGEST_BYTES) {
      showTabNoticeBlock({ text: `${file.name} is larger than 100 MB. Put it in the folder with the Files app instead.`, tone: 'bad' })
      continue
    }
    try {
      const target = await storeBesideNoteBlock(file, notePath, droppedNameBlock(file.name))
      const { from, to } = view.state.selection.main
      const insert = `${file.type.startsWith('image/') ? '!' : ''}[[${target}]]${files.length > 1 ? '\n' : ''}`
      view.dispatch({ changes: { from, to, insert }, selection: { anchor: from + insert.length }, userEvent: 'input.drop' })
    } catch (error) {
      showTabErrorNoticeBlock(`Could not keep ${file.name}`, error)
    }
  }
  view.focus()
}
