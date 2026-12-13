import { useCallback, useEffect, useState } from 'react'
import { useNativeChromeImmersionBlock } from './useNativeChromeImmersionBlock'

/**
 * Focus mode for a reader (PDF, EPUB): the reader takes the whole window as
 * `fixed inset-0`, the native iOS chrome leaves, and Escape goes back. The
 * reader draws itself that way while `focusMode` is true, with its controls
 * floating as a pill that stays on screen.
 *
 * `leaveFocusMode` is for keys pressed inside an iframe, which never reach
 * this window.
 */
export function useReaderFocusModeBlock(): {
  focusMode: boolean
  toggleFocusMode: () => void
  leaveFocusMode: () => void
} {
  const [focusMode, setFocusMode] = useState(false)
  useNativeChromeImmersionBlock(focusMode)

  useEffect(() => {
    if (!focusMode) return
    const onKeyDownBlock = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFocusMode(false)
    }
    window.addEventListener('keydown', onKeyDownBlock)
    return () => window.removeEventListener('keydown', onKeyDownBlock)
  }, [focusMode])

  return {
    focusMode,
    toggleFocusMode: useCallback(() => setFocusMode((on) => !on), []),
    leaveFocusMode: useCallback(() => setFocusMode(false), []),
  }
}
