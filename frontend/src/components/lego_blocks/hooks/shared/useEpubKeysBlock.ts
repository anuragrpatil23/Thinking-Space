import { useCallback, useEffect, useRef } from 'react'
import { epubKeyTurnBlock } from '@/services/lego_blocks/units/epubReaderBlock'

/** A book's keys: turning, and taking back the last mark. The same whether the
    window has the focus (heard here, while `enabled`) or a page's iframe does
    (pass its events to the handler this returns). */
export function useEpubKeysBlock(enabled: boolean, params: {
  paged: boolean
  turnPage: (direction: 1 | -1) => void
  /** Returns whether there was a mark to take back. */
  undoLastMark: () => boolean
}): (event: KeyboardEvent) => void {
  const paramsRef = useRef(params)
  paramsRef.current = params

  const handleKey = useCallback((event: KeyboardEvent) => {
    const { paged, turnPage, undoLastMark } = paramsRef.current
    const target = event.target as HTMLElement | null
    if (target && (target.isContentEditable || /^(?:INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return
    if ((event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === 'z') {
      if (undoLastMark()) event.preventDefault()
      return
    }
    const direction = epubKeyTurnBlock(event, paged, !!target?.closest?.('button, a, [role="button"], [role="menuitem"]'))
    if (!direction) return
    event.preventDefault()
    turnPage(direction)
  }, [])

  useEffect(() => {
    if (!enabled) return
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [enabled, handleKey])
  return handleKey
}
