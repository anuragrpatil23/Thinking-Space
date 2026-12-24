import { useEffect, useRef } from 'react'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'

/**
 * Reads at once, then again when `refreshKey` has changed, but at most once in `everyMs`, and never for a
 * page that is behind another (it catches up when it is in front again). For what is dear to work out and
 * may be some minutes old: while sessions run, the activity changes every few seconds.
 *
 * A last change is never lost: one that comes too early is read when its time is there.
 */
export function useReadSeldomBlock(refreshKey: unknown, everyMs: number, read: () => void): void {
  const active = useRouteActivityBlock()
  const last = useRef<{ key: unknown; at: number } | null>(null)
  const latest = useRef(read)
  useEffect(() => { latest.current = read })

  useEffect(() => {
    if (!active || (last.current && last.current.key === refreshKey)) return
    const go = () => {
      last.current = { key: refreshKey, at: Date.now() }
      latest.current()
    }
    const wait = last.current ? last.current.at + everyMs - Date.now() : 0
    if (wait <= 0) return go()
    const timer = window.setTimeout(go, wait)
    return () => window.clearTimeout(timer)
  }, [active, everyMs, refreshKey])
}

/** The status line of a session at work reports the plan's meters about every five minutes. */
export const LIMITS_EVERY_MS = 4 * 60_000
