import { useCallback, useEffect, useState } from 'react'
import { useNativeChromeImmersionBlock } from './useNativeChromeImmersionBlock'
import { pageTopChangedBlock } from '@/services/lego_blocks/units/pageTopColorBlock'

/**
 * Focus mode for a reader (PDF, EPUB, a note): the reader takes the whole window as
 * `fixed inset-0`, the native iOS chrome leaves, and Escape goes back. The
 * reader draws itself that way while `focusMode` is true, with its controls
 * floating as a pill that stays on screen (a note keeps its own header).
 *
 * `leaveFocusMode` is for keys pressed inside an iframe, which never reach
 * this window.
 *
 * `escapeIsTaken`: something nearer has Escape first, such as a note being
 * written, which it ends; the next Escape leaves the full screen.
 *
 * `paper`: the reader's own page colour (Night, Sepia …), whatever the app's theme. In focus mode
 * the reader runs under the clock, so the iOS shell is told to look again when it changes; else
 * iPadOS drew its fade behind the clock in the old colour, light over a black page.
 *
 * `opensFull`: it starts as a full page (a book on the iPhone and iPad). `showing`: false while the
 * reader is behind another file or page, where it must not keep the app's bars away.
 */
export function useReaderFocusModeBlock({ paper, escapeIsTaken = false, opensFull = false, showing = true }: { paper?: string; escapeIsTaken?: boolean; opensFull?: boolean; showing?: boolean } = {}): {
  focusMode: boolean
  toggleFocusMode: () => void
  leaveFocusMode: () => void
} {
  const [focusMode, setFocusMode] = useState(opensFull)
  useNativeChromeImmersionBlock(focusMode && showing)

  useEffect(() => {
    if (focusMode) pageTopChangedBlock()
  }, [focusMode, paper])

  useEffect(() => {
    if (!focusMode || escapeIsTaken) return
    const onKeyDownBlock = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFocusMode(false)
    }
    window.addEventListener('keydown', onKeyDownBlock)
    return () => window.removeEventListener('keydown', onKeyDownBlock)
  }, [focusMode, escapeIsTaken])

  return {
    focusMode,
    toggleFocusMode: useCallback(() => setFocusMode((on) => !on), []),
    leaveFocusMode: useCallback(() => setFocusMode(false), []),
  }
}
