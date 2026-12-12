import { useCallback, useState } from 'react'
import { READING_MARK_PALETTE_ORCH } from '@/services/orchestrators/readingMarksOrch'

/** The colours a highlight on words can have: the palette without the pen's own. */
export const READING_HIGHLIGHT_COLORS_BLOCK = READING_MARK_PALETTE_ORCH.filter((color) => color.key !== 'ink')

const LAST_COLOR_KEY_BLOCK = 'thinkspc:reading-mark-color'

function readLastColorBlock(): string {
  try {
    const stored = window.localStorage.getItem(LAST_COLOR_KEY_BLOCK)
    if (stored && READING_HIGHLIGHT_COLORS_BLOCK.some((color) => color.key === stored)) return stored
  } catch {
    // Falls through to the default.
  }
  return READING_HIGHLIGHT_COLORS_BLOCK[0].key
}

/** The colour last highlighted with, remembered on this device and shared by
 *  notes, articles and books. */
export function useReadingMarkColorBlock(): { colorKey: string; rememberColor: (key: string) => void } {
  const [colorKey, setColorKey] = useState(readLastColorBlock)
  const rememberColor = useCallback((key: string) => {
    if (key === colorKey) return
    setColorKey(key)
    try {
      window.localStorage.setItem(LAST_COLOR_KEY_BLOCK, key)
    } catch {
      // The colour just is not remembered.
    }
  }, [colorKey])
  return { colorKey, rememberColor }
}
