// The words of a note that never reached its file, offered back on the note's own page.
// The same line, the same look for drafts and the same steps as on New Note; what is here is
// only how an open document takes the text. See docs/contracts/DURABILITY.md, "Restoring a draft".

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { useNoteDraftRecoveryBlock } from '@/components/lego_blocks/hooks/shared/useNoteDraftRecoveryBlock'
import { useNoteDraftRestoreBlock } from '@/components/lego_blocks/hooks/shared/useNoteDraftRestoreBlock'
import NoteDraftBannerBlock from '@/components/lego_blocks/integrations/NoteDraftBannerBlock'

export function useOpenNoteDraftsBlock({ path, offers, phone, content, text, readText, showText, busy, canSave, saveFailed, ownDraftId, saveAll, onRestored, onStopped }: {
  path: string
  /** This is a note on a page of its own, not a drawing, a web page or a preview. */
  offers: boolean
  phone: boolean
  /** The file as it was read; null while it is not. */
  content: string | null
  /** What is on screen: the text being edited, or the file's. */
  text: string
  /** The same, as it is this moment: typing reaches `text` only when it pauses. */
  readText: () => string
  /** Brings `text` up to `readText`. */
  showText: () => void
  busy: boolean
  canSave: boolean
  saveFailed: boolean
  ownDraftId: string
  saveAll: () => Promise<boolean>
  /** Opens the editor on this text. Nothing is written before the editor's own save. */
  onRestored: (draftId: string, text: string, file: { content: string; mtime: number; hash: string }) => void
  onStopped: (reason: string) => void
}): ReactNode {
  const { recoverableDrafts, besideFile, discardDraft, forgetDraft, recheck } = useNoteDraftRecoveryBlock({ own: [ownDraftId], onlyNote: offers ? path : null })
  // The file was written, here or elsewhere: it may have the words by now.
  useEffect(() => { recheck() }, [content, recheck])

  const [savingFirst, setSavingFirst] = useState(false)
  const readRef = useRef(readText)
  readRef.current = readText
  const textRef = useMemo(() => ({ get current() { return readRef.current() } }), [])
  const fileRef = useRef(content ?? '')
  fileRef.current = content ?? ''
  const restore = useNoteDraftRestoreBlock({
    content: text,
    contentRef: textRef,
    baseRef: fileRef,
    busy: busy || savingFirst || content === null,
    canSave,
    saveFailed,
    makeThisTodo: false,
    switchTo: () => {},
    save: async () => {
      setSavingFirst(true)
      await saveAll()
      setSavingFirst(false)
    },
    adopt: (entry, note) => {
      if (note.targetPath !== path) {
        onStopped('This note and the unsaved one each have a drawing, and a note has room for one. Restore it on New Note, where it becomes a note of its own.')
        return
      }
      if (!note.onDisk) {
        onStopped('The file of this note could not be read. The unsaved note was not restored, and nothing was changed.')
        return
      }
      onRestored(entry.id, note.content, note.onDisk)
      forgetDraft(entry.id)
    },
    adoptTasks: () => {},
    onStopped,
    onDrawing: onStopped,
  })

  if (recoverableDrafts.length === 0) return null
  const line = (
    <NoteDraftBannerBlock
      drafts={recoverableDrafts} besideFile={besideFile} phone={phone}
      onRestore={(entry) => { showText(); restore(entry) }} onDiscard={(id) => { void discardDraft(id) }}
    />
  )
  // The line lies on the page it is on. Here it gets room of its own, so that it covers no text.
  return phone ? line : <div className="relative h-14 shrink-0">{line}</div>
}
