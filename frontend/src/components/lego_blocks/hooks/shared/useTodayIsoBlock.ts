import { useState } from 'react'
import { wakingDayBlock } from '@/services/lego_blocks/units/wakingDayBlock'
import { useVisibleIntervalBlock } from './useVisibleIntervalBlock'

const RECHECK_INTERVAL_MS = 60_000

/**
 * Today (`YYYY-MM-DD`), kept current while mounted. A day runs from waking up to
 * waking up (`wakingDayBlock`), so after midnight it is still the day before.
 *
 * The app stays open for days, so a `new Date()` read into state or a memo at
 * mount is yesterday by morning. Anything that remembers "today" takes it from
 * here and lists it as a dependency. Re-renders only when the day changes.
 *
 * Re-checked each minute rather than with one timeout to midnight: a timeout
 * stands still while the Mac sleeps, and would fire hours late.
 */
export function useTodayIsoBlock(): string {
  const [, setToday] = useState(() => wakingDayBlock(new Date()))
  useVisibleIntervalBlock(() => setToday(wakingDayBlock(new Date())), RECHECK_INTERVAL_MS)
  // Not the state: the sessions a render was given may have said since when it is today.
  return wakingDayBlock(new Date())
}
