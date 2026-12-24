import { useCallback, useEffect, useState } from 'react'
import { useNativeChromeImmersionBlock } from './useNativeChromeImmersionBlock'
import { dispatchTopChromeAppearanceBlock } from '@/services/lego_blocks/units/topChromeAppearanceBlock'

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
 * `darkPage`: the reader's look is dark (Night) whatever the app's theme. In
 * focus mode the reader runs under the status bar, so iOS is told the top of
 * the screen is dark; otherwise, with the app in light, iPadOS drew its
 * status-bar fade light over a black page (2026-12-18).
 */
export function useReaderFocusModeBlock({ darkPage = false, escapeIsTaken = false }: { darkPage?: boolean; escapeIsTaken?: boolean } = {}): {
  focusMode: boolean
  toggleFocusMode: () => void
  leaveFocusMode: () => void
} {
  const [focusMode, setFocusMode] = useState(false)
  useNativeChromeImmersionBlock(focusMode)

  useEffect(() => {
    if (!focusMode || !darkPage) return
    dispatchTopChromeAppearanceBlock({ dark: true })
    return () => dispatchTopChromeAppearanceBlock({ dark: false })
  }, [focusMode, darkPage])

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
