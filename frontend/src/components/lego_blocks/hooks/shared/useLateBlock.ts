import { useEffect, useState } from 'react'

/** Most work is over by then, and a mark that comes and goes at once only flickers. */
export const LATE_MS_BLOCK = 300

/** True once `on` has been true for a while; false again at once. */
export function useLateBlock(on: boolean, after = LATE_MS_BLOCK): boolean {
  const [late, setLate] = useState(false)
  useEffect(() => {
    if (!on) return undefined
    const timer = window.setTimeout(() => setLate(true), after)
    return () => { window.clearTimeout(timer); setLate(false) }
  }, [on, after])
  return on && late
}
