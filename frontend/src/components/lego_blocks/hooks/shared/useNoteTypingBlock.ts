import type { MarkdownRichEditorBlockHandle } from '@/components/lego_blocks/integrations/MarkdownRichEditorLazyBlock'
import { useStartNoteBlock } from '@/components/lego_blocks/hooks/shared/useStartNoteBlock'
import { useTypeIfEmptyBlock } from '@/components/lego_blocks/hooks/shared/useTypeIfEmptyBlock'
import { useTypingOnOpenBlock } from '@/components/lego_blocks/hooks/shared/useTypingOnOpenBlock'
import { thisDeviceLabelBlock } from '@/services/lego_blocks/units/thisDeviceLabelBlock'

/** When New Note's page takes typing: as it opens, when a new note is asked for, and when the page is touched in the rail. */
export function useNoteTypingBlock(note: {
  /** The note's file has been read. */
  readyForTyping: boolean
  editorBody: string
  makeThisTodo: boolean
  setNoteKind: (kind: 'thought') => void
  startNewNote: (where?: string | null) => Promise<void>
  openTodaysNote: () => Promise<void>
}, { onIos, phone }: { onIos: boolean; phone: boolean }) {
  // Not under a finger: the keyboard would come up over the page each time it is opened. A new note asked for does,
  // and on the iPad (in a narrow window too, which is laid out as a phone) an empty one that was touched in the rail or the drawer.
  const typing = useTypingOnOpenBlock<MarkdownRichEditorBlockHandle>({ ready: note.readyForTyping, enabled: !phone && !onIos })
  useTypeIfEmptyBlock({ enabled: onIos && thisDeviceLabelBlock() !== 'This iPhone', ready: note.readyForTyping, empty: !note.editorBody.trim(), takeTyping: typing.takeTyping })
  const startNote = useStartNoteBlock({ isTodo: note.makeThisTodo, showNote: () => note.setNoteKind('thought'), startNewNote: note.startNewNote, openTodaysNote: note.openTodaysNote, takeTyping: typing.takeTyping })
  return { typing, startNote }
}
