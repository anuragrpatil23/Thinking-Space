import { useCallback, useEffect, useRef, useState } from 'react'

/** Long enough to read "Discarded" and change one's mind. */
export const DISCARD_AFTER_MS_BLOCK = 10_000

/**
 * Throwing something away that can be taken back. `discard` only marks it; `commit`
 * runs once the time has passed, or when the person leaves (`here` turns false, or
 * the view goes). If the app closes before that, nothing was committed, so the
 * thing is still there the next time.
 */
export function useDelayedDiscardBlock(commit: (id: string) => void, here: boolean): {
  discarded: ReadonlySet<string>
  discard: (id: string) => void
  undo: (id: string) => void
} {
  const [discarded, setDiscarded] = useState<ReadonlySet<string>>(() => new Set())
  const timers = useRef(new Map<string, number>())
  const latest = useRef(commit)
  latest.current = commit

  const drop = useCallback((id: string) => {
    window.clearTimeout(timers.current.get(id))
    timers.current.delete(id)
    setDiscarded(current => new Set([...current].filter(other => other !== id)))
  }, [])
  const finish = useCallback((id: string) => {
    if (!timers.current.has(id)) return
    drop(id)
    latest.current(id)
  }, [drop])
  const discard = useCallback((id: string) => {
    if (timers.current.has(id)) return
    timers.current.set(id, window.setTimeout(() => finish(id), DISCARD_AFTER_MS_BLOCK))
    setDiscarded(current => new Set([...current, id]))
  }, [finish])

  const finishAll = useCallback(() => { for (const id of [...timers.current.keys()]) finish(id) }, [finish])
  useEffect(() => { if (!here) finishAll() }, [here, finishAll])
  useEffect(() => finishAll, [finishAll])

  return { discarded, discard, undo: drop }
}
