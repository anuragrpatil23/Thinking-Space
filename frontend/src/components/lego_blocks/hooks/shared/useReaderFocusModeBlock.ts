import { useCallback, useEffect, useState } from 'react'
import { useNativeChromeImmersionBlock } from './useNativeChromeImmersionBlock'
import { dispatchTopChromeAppearanceBlock } from '@/services/lego_blocks/units/topChromeAppearanceBlock'

/**
 * Focus mode for a reader (PDF, EPUB): the reader takes the whole window as
 * `fixed inset-0`, the native iOS chrome leaves, and Escape goes back. The
 * reader draws itself that way while `focusMode` is true, with its controls
 * floating as a pill that stays on screen.
 *
 * `leaveFocusMode` is for keys pressed inside an iframe, which never reach
 * this window.
 *
 * `darkPage`: the reader's look is dark (Night) whatever the app's theme. In
 * focus mode the reader runs under the status bar, so iOS is told the top of
 * the screen is dark; otherwise, with the app in light, iPadOS drew its
 * status-bar fade light over a black page (2026-12-18).
 */
export function useReaderFocusModeBlock({ darkPage = false }: { darkPage?: boolean } = {}): {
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
