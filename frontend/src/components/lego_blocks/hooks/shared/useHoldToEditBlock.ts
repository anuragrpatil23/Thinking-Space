// Holding on a note that is being read, to start editing at that place; a finger's tap under its last line, to go on at the end.
// See docs/contracts/EDITOR.md, "Live preview + hold-to-edit".

import { useEffect, useRef, type PointerEvent, type RefObject } from 'react'

import { useTapBelowToWriteBlock } from '@/components/lego_blocks/hooks/shared/useTapBelowToWriteBlock'
import type { EditorCursorHintBlock } from '@/components/lego_blocks/units/editorCursorHintBlock'

export function useHoldToEditBlock({ enabled, startEditing, isEditing, tapBelow, scrollRef }: {
  enabled: boolean
  startEditing: () => void
  isEditing: boolean
  /** The whole text is there to be read, so what is under it is its end. */
  tapBelow: boolean
  scrollRef: RefObject<HTMLElement | null>
}) {
  const pendingEditCaretHintRef = useRef<EditorCursorHintBlock | null>(null)
  const longPressTimerRef = useRef<number | null>(null)
  const longPressStartRef = useRef<{ x: number; y: number } | null>(null)

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = null
    }
    longPressStartRef.current = null
  }

  const captureCaretHintAtPoint = (ownerDocument: Document, x: number, y: number) => {
    pendingEditCaretHintRef.current = null
    const doc = ownerDocument as Document & {
      caretRangeFromPoint?: (px: number, py: number) => Range | null
    }
    const range = doc.caretRangeFromPoint?.(x, y)
    const node = range?.startContainer
    if (range && node && node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent ?? ''
      const offset = range.startOffset
      pendingEditCaretHintRef.current = {
        before: text.slice(Math.max(0, offset - 24), offset),
        after: text.slice(offset, offset + 32),
      }
    }
  }

  const handleViewPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (!enabled) return
    // Primary button / touch / pen only — never right-click or secondary.
    if (event.button !== 0) return
    const target = event.target as HTMLElement
    if (target.closest('a,button,input,textarea,select,summary,[role="button"],img,video,audio')) return
    const ownerDocument = event.currentTarget.ownerDocument
    const { clientX, clientY } = event
    longPressStartRef.current = { x: clientX, y: clientY }
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null
      // If the hold turned into a text selection, respect that — don't hijack.
      const selection = ownerDocument.getSelection?.()
      if (selection && !selection.isCollapsed) { longPressStartRef.current = null; return }
      captureCaretHintAtPoint(ownerDocument, clientX, clientY)
      startEditing()
    }, 450)
  }

  const handleViewPointerMove = (event: PointerEvent<HTMLElement>) => {
    const start = longPressStartRef.current
    if (!start) return
    // Any real movement means scrolling or selecting, not a long-press.
    if (Math.abs(event.clientX - start.x) > 10 || Math.abs(event.clientY - start.y) > 10) {
      clearLongPressTimer()
    }
  }

  useTapBelowToWriteBlock({
    on: tapBelow, scrollRef,
    write: () => {
      clearLongPressTimer()
      pendingEditCaretHintRef.current = 'end'
      startEditing()
    },
  })
  // A place is for the one time it was asked for, not for the pencil afterwards.
  useEffect(() => { if (!isEditing) pendingEditCaretHintRef.current = null }, [isEditing])

  return { pendingEditCaretHintRef, clearLongPressTimer, handleViewPointerDown, handleViewPointerMove }
}
