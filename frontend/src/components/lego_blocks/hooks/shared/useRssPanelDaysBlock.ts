import { useEffect, useRef } from 'react'
import { useDaysInViewBlock, type DaysInViewBlock } from '@/components/lego_blocks/hooks/shared/useDaysInViewBlock'
import type { useRssPanelFoldsBlock } from '@/components/lego_blocks/hooks/shared/useRssPanelFoldsBlock'
import type { useRssPanelListBlock } from '@/components/lego_blocks/hooks/shared/useRssPanelListBlock'

/** All days under one another, for the page whose title says the day (DayInViewTitleBlock). */
export interface RssPanelDaysBlock {
  inView: DaysInViewBlock
  /** Every day with a story, the newest first, also those not drawn yet. */
  days: string[]
  goTo: (day: string) => void
}

const isDay = (day: string) => day !== 'undated'

/** Tells the page about the days; null while the panel shows one day, or cards that have no days. */
export function useRssPanelDaysBlock({ isList, isAll, list, folds, onDays }: {
  /** The panel stands as a list; cards have no days. */
  isList: boolean
  isAll: boolean
  list: ReturnType<typeof useRssPanelListBlock>
  folds: ReturnType<typeof useRssPanelFoldsBlock>
  onDays: ((days: RssPanelDaysBlock | null, isList: boolean) => void) | undefined
}) {
  const drawn = list.dayInbox.map(({ day }) => day).filter(isDay)
  const inView = useDaysInViewBlock(drawn, list.reached.later.filter(isDay).length === 0)
  const goTo = (day: string) => {
    list.reached.reach(day)
    if (folds.foldedDays.has(day)) folds.toggleDayFolded(day)
    inView.goTo(day)
  }
  const latest = useRef(goTo)
  latest.current = goTo
  const known = [...drawn, ...list.reached.later.filter(isDay)].join(' ')
  useEffect(() => {
    onDays?.(isAll && known ? { inView, days: known.split(' '), goTo: day => latest.current(day) } : null, isList)
  }, [isList, isAll, known, inView, onDays])
  const { later, reachMore } = list.reached
  /** What either list is given with its days. */
  return { inView: isAll ? inView : null, onNearEnd: later.length > 0 ? reachMore : undefined }
}
