import { useState } from 'react'
import { isoDayLocalBlock } from '@/services/lego_blocks/units/localDateBlock'
import { useVisibleIntervalBlock } from './useVisibleIntervalBlock'

const RECHECK_INTERVAL_MS = 60_000

/**
 * Today's local calendar day (`YYYY-MM-DD`), kept current while mounted.
 *
 * The app stays open for days, so a `new Date()` read into state or a memo at
 * mount is yesterday by morning. Anything that remembers "today" takes it from
 * here and lists it as a dependency. Re-renders only when the day changes.
 *
 * Re-checked each minute rather than with one timeout to midnight: a timeout
 * stands still while the Mac sleeps, and would fire hours late.
 */
export function useTodayIsoBlock(): string {
  const [today, setToday] = useState(() => isoDayLocalBlock(new Date()))
  useVisibleIntervalBlock(() => setToday(isoDayLocalBlock(new Date())), RECHECK_INTERVAL_MS)
  return today
}
