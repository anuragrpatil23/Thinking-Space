import { useCallback, useRef, useState, useSyncExternalStore } from 'react'
import {
  epubReadingSourceOrch,
  mintReadingMarkIdOrch,
  openReadingMarksOrch,
  type LiveReadingMarkBlock,
  type ReadingMarkBlock,
  type ReadingMarksSessionOrch,
} from '@/services/orchestrators/readingMarksOrch'

const EMPTY_LIVE_BLOCK: readonly LiveReadingMarkBlock[] = []

/* The store of one book's marks: open, read, change, and take back what was
   made in this sitting. */
export function useEpubMarkSessionBlock(path: string, enabled: boolean) {
  const [session, setSession] = useState<ReadingMarksSessionOrch | null>(null)
  const sessionRef = useRef<ReadingMarksSessionOrch | null>(null)
  sessionRef.current = session
  /* Marks made in this sitting, oldest first: what Undo takes back. */
  const madeHereRef = useRef<string[]>([])

  const mint = useCallback((now: number) => {
    const id = mintReadingMarkIdOrch(now)
    madeHereRef.current.push(id)
    return id
  }, [])

  const subscribe = useCallback((listener: () => void) =>
    session ? session.subscribe(listener) : () => {}, [session])
  const marks = useSyncExternalStore(subscribe, () => session?.getLive() ?? EMPTY_LIVE_BLOCK)

  /** Called once the book is open: its identifier names the mark folder. */
  const openBook = useCallback((identifier: string | null | undefined): (() => void) => {
    if (!enabled) return () => {}
    madeHereRef.current = []
    const opened = openReadingMarksOrch(epubReadingSourceOrch(path, identifier ?? null))
    setSession(opened)
    return () => {
      opened.close()
      setSession((current) => (current === opened ? null : current))
    }
  }, [enabled, path])

  const updateMark = useCallback((id: string, patch: Partial<ReadingMarkBlock>) => {
    const current = session?.get(id)
    if (session && current && current.del === 0) session.put(id, { ...current, ...patch })
  }, [session])

  /* Takes back the newest mark made in this sitting that is still there. */
  const undoLast = useCallback((): boolean => {
    const made = madeHereRef.current
    while (made.length > 0) {
      const id = made.pop()!
      if (session?.get(id)?.del !== 0) continue
      session.remove(id)
      return true
    }
    return false
  }, [session])

  return {
    session,
    /** The session for listeners that outlive a render. */
    getSession: useCallback(() => sessionRef.current, []),
    marks,
    mint,
    openBook,
    updateMark,
    undoLast,
    canUndo: marks.some((entry) => madeHereRef.current.includes(entry.id)),
  }
}
