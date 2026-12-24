import { useLayoutEffect, useRef, useState } from 'react'
import { betweenChartScalesBlock, type ChartScaleBlock } from '@/services/lego_blocks/units/chartScaleBlock'

const TAKES = 380
const isStill = () => typeof window === 'undefined' || typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * A chart's scales, sliding from the last ones to these whenever `key` changes
 * (log for linear, another stretch, differences): every line and mark goes to
 * its new place. A change of size, or a pinch, which moves by itself, is no new
 * key. At rest nothing runs, and it hands back `to` itself: keep `to` the same
 * between draws (`useMemo`) and what hangs on it is not drawn again.
 */
export function useSlidingScalesBlock<S extends Record<string, ChartScaleBlock>>(to: S, key: string): S {
  const from = useRef<S | null>(null)
  const drawn = useRef(to)
  const was = useRef(key)
  const [share, setShare] = useState(1)
  useLayoutEffect(() => {
    if (was.current === key) return
    was.current = key
    if (isStill()) return
    from.current = drawn.current
    setShare(0)
    let frame = 0
    const start = performance.now()
    const step = (now: number) => {
      const past = Math.min(1, (now - start) / TAKES)
      if (past === 1) from.current = null
      setShare(1 - (1 - past) ** 3)
      if (past < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => { cancelAnimationFrame(frame); from.current = null }
  }, [key])
  const before = from.current
  const now = share < 1 && before
    ? Object.fromEntries(Object.entries(to).map(([name, scale]) => [name, before[name] ? betweenChartScalesBlock(before[name], scale, share) : scale])) as S
    : to
  useLayoutEffect(() => { drawn.current = now })
  return now
}
