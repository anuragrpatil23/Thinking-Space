import { useSyncExternalStore, type CSSProperties, type HTMLAttributes } from 'react'
import { readMarkdownEditorSettingsBlock, subscribeMarkdownEditorSettingsBlock } from '@/services/lego_blocks/integrations/markdownEditorSettingsBlock'
import '@/themes/note-width.css'

/** The column to keep a note's text to, in px; 0 when it is as wide as the window. */
function noteColumnBlock(): number {
  const { noteInMiddle, noteWidthPx } = readMarkdownEditorSettingsBlock()
  return noteInMiddle ? noteWidthPx : 0
}

/**
 * Where the Explorer shows a note: read or written, its text stands in the middle at the width chosen in
 * Settings ▸ Reading and writing (themes/note-width.css). Only here: a note on the canvas or in a side panel,
 * and any note on a phone, fills the place it was given.
 */
export default function NoteColumnBlock({ onPhone, children, ...section }: HTMLAttributes<HTMLElement> & { onPhone: boolean }) {
  const chosen = useSyncExternalStore(subscribeMarkdownEditorSettingsBlock, noteColumnBlock)
  const column = onPhone ? 0 : chosen
  return <section {...section} data-note-column={column > 0 ? '' : undefined} style={column > 0 ? { '--note-column': `${column}px` } as CSSProperties : undefined}>{children}</section>
}
