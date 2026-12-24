import { useCallback, useEffect, useRef, type RefObject } from 'react'
import { useReaderFocusModeBlock } from '@/components/lego_blocks/hooks/shared/useReaderFocusModeBlock'
import { useReaderTapControlsBlock } from '@/components/lego_blocks/hooks/shared/useReaderTapControlsBlock'
import type { ReaderFullPageBlock } from '@/components/lego_blocks/units/ReaderToolbarPartsBlock'

/**
 * A book or PDF as large as the window (`useReaderFocusModeBlock`), and with `fullPage`, on the iPhone and
 * iPad, opened that way with one bar that a finger's tap on `pageRef` brings and sends away.
 * `marks`: while something is selected or a mark's bar is open, a tap only puts that away.
 * `hear` is for the taps of a book's own frames, which never reach `pageRef`.
 */
export function useReaderFullPageBlock({ paper, showing, fullPage, marks, pageRef }: {
  paper: string
  showing: boolean
  fullPage: ReaderFullPageBlock | undefined
  marks: { selection: unknown; activeMark: unknown }
  pageRef: RefObject<HTMLElement | null>
}) {
  const focus = useReaderFocusModeBlock({ paper, opensFull: !!fullPage, showing })
  const { focusMode, leaveFocusMode } = focus
  const isFull = focusMode && !!fullPage
  const marksRef = useRef(marks)
  marksRef.current = marks
  const { controlsShown, hear } = useReaderTapControlsBlock({ on: isFull, isBusy: useCallback(() => Boolean(marksRef.current.selection || marksRef.current.activeMark), []) })
  useEffect(() => {
    const page = pageRef.current
    page?.addEventListener('pointerdown', hear, true)
    page?.addEventListener('click', hear)
    return () => { page?.removeEventListener('pointerdown', hear, true); page?.removeEventListener('click', hear) }
  }, [hear, pageRef])
  /** What the toolbar is told, or null where there is no full page. `always`: nothing to tap yet, so the bar stays. */
  const bar = (always: boolean) => (isFull && fullPage ? { ...fullPage, shown: controlsShown || always, onLeave: leaveFocusMode } : null)
  return { ...focus, isFull, controlsShown, hear, bar }
}
