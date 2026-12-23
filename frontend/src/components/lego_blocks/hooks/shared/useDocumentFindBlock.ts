import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

export interface DocumentFindControlBlock {
  /** 0 when closed; a new number for every ⌘F, which puts the cursor back in the field. */
  asked: number
  open: () => void
  close: () => void
  /** Set by the open bar, for ⌘G. */
  stepRef: { current: ((direction: 1 | -1) => void) | null }
  /** For keys pressed inside a book's page, which never reach the window. True when it was for find. */
  onKey: (event: KeyboardEvent) => boolean
}

/* Find in the open document: whether its bar is open, and its keys. Heard
   only while the document is the one showing, and before anything else, so
   Escape closes the bar and not the full screen behind it. */
export function useDocumentFindBlock(enabled: boolean, path: string): DocumentFindControlBlock {
  const [asked, setAsked] = useState(0)
  const askedRef = useRef(asked)
  askedRef.current = asked
  const stepRef = useRef<((direction: 1 | -1) => void) | null>(null)
  const open = useCallback(() => setAsked((n) => n + 1), [])
  const close = useCallback(() => setAsked(0), [])

  const onKey = useCallback((event: KeyboardEvent): boolean => {
    const key = event.key.toLowerCase()
    const command = (event.metaKey || event.ctrlKey) && !event.altKey
    const isOpen = askedRef.current > 0
    if (command && key === 'f' && !event.shiftKey) open()
    else if (command && key === 'g' && isOpen) stepRef.current?.(event.shiftKey ? -1 : 1)
    else if (key === 'escape' && isOpen) {
      const field = event.target as HTMLElement | null
      /* A note being written on a mark has its own Escape. */
      if (field?.closest?.('textarea, [contenteditable="true"]')) return false
      close()
    } else return false
    event.preventDefault()
    event.stopImmediatePropagation()
    return true
  }, [close, open])

  useEffect(() => {
    if (!enabled) return
    const listener = (event: KeyboardEvent) => { onKey(event) }
    window.addEventListener('keydown', listener, true)
    return () => window.removeEventListener('keydown', listener, true)
  }, [enabled, onKey])

  useEffect(() => close, [close, path])

  return useMemo(() => ({ asked, open, close, stepRef, onKey }), [asked, close, onKey, open])
}
