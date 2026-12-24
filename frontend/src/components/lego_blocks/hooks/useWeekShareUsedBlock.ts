import { useCallback, useEffect, useRef, useState } from 'react'
import { useVisibleIntervalBlock } from '@/components/lego_blocks/hooks/shared/useVisibleIntervalBlock'
import type { WeekShareUsedBlock } from '@/services/lego_blocks/units/weekShareUsedBlock'

const LOOK_AGAIN_MS = 60_000

/**
 * How much of the week's usage some Claude Code sessions have taken since a
 * moment (ISO), in percent of the week. One given as `id|from|until` counts
 * only for that time (`until` empty: until now). Null until it is read, and while
 * `since` is null, when nothing is read at all. It looks again once a minute
 * while on screen.
 */
export function useWeekShareUsedBlock(since: string | null, sessionIds: readonly string[]): WeekShareUsedBlock | null {
  const [used, setUsed] = useState<WeekShareUsedBlock | null>(null)
  const ids = [...new Set(sessionIds)].sort().join(' ')
  const newest = useRef(0)
  const load = useCallback(async () => {
    const mine = ++newest.current
    if (!since) { setUsed(null); return }
    // Fetched when asked for: the AI-activity layer is not part of the app's start.
    const found = await import('@/services/orchestrators/weekShareOrch').then(orch => orch.loadWeekShareUsedOrch(since, ids ? ids.split(' ') : [])).catch(() => null)
    if (mine === newest.current && found) setUsed(found)
  }, [since, ids])
  useEffect(() => { void load(); return () => { newest.current += 1 } }, [load])
  useVisibleIntervalBlock(() => void load(), since ? LOOK_AGAIN_MS : null)
  return used
}
