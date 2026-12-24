import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { UseAiActivityResult } from '@/components/lego_blocks/hooks/shared/useAiActivityBlock'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { anchorDayBlock, dayAfterRolloverBlock } from '@/services/lego_blocks/units/aiActivityRangeBlock'
import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { wakingDayBlock } from '@/services/lego_blocks/units/wakingDayBlock'

/** The view a selection was made in. Its detail docks below that view, so it
 *  appears where it was asked for, and only one is open at a time. */
export type AiActivityDrillSourceBlock = 'heatmap' | 'trend' | 'totals'

export interface AiActivityDayRangeBlock { startIso: string; endIso: string }

function fmtDateShort(iso: string): string {
  return new Date(iso + 'T00:00:00').toLocaleDateString(appLocaleBlock(), {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
}

/**
 * The day or days picked in the AI activity panel, and the sittings in them.
 * Opens on today, and stays on it when the date changes overnight.
 *
 * Beside the vault graph it also drives the graph: `onSelectionChange` hears
 * every selection, and one sitting can be the graph's own (`selectedChainKey`)
 * until another day is picked or the graph lets go of it (`deselectNonce`).
 */
export function useAiActivityDrillBlock({ activity, activeProject, initialDrillToday, onSelectionChange, onSelectChain, deselectNonce }: {
  activity: UseAiActivityResult
  activeProject: string | null
  /** False beside the graph, which starts with nothing picked. */
  initialDrillToday: boolean
  onSelectionChange?: (chains: ActivityChain[], meta: { label: string; active: boolean }) => void
  onSelectChain?: (chain: ActivityChain) => void
  deselectNonce?: number
}) {
  const { todayIso, startIso: rangeStartIso, endIso: rangeEndIso } = activity
  const [source, setSource] = useState<AiActivityDrillSourceBlock>('heatmap')
  const [date, setDate] = useState<string | null>(() => (initialDrillToday ? todayIso : null))
  const [range, setRange] = useState<AiActivityDayRangeBlock | null>(null)
  const active = date != null || range != null

  const lastTodayRef = useRef(todayIso)
  useEffect(() => {
    const previous = lastTodayRef.current
    if (previous === todayIso) return
    lastTodayRef.current = todayIso
    if (!initialDrillToday) return
    setDate(picked => dayAfterRolloverBlock(picked, previous, todayIso, { startIso: rangeStartIso, endIso: rangeEndIso }))
  }, [todayIso, rangeStartIso, rangeEndIso, initialDrillToday])

  /** Whether an instant falls in the days picked. */
  const holds = useCallback((iso: string) => {
    const day = wakingDayBlock(iso)
    if (date) return day === date
    return range !== null && day >= range.startIso && day <= range.endIso
  }, [date, range])

  // A picked project is a filter on the detail, not a highlight in it: its chip
  // gives the total of the range, and the detail has to agree with that.
  const chains = useMemo(
    () => (active ? activity.chains.filter(c => holds(c.startedIso) && (!activeProject || c.project === activeProject)) : []),
    [active, activity.chains, activeProject, holds],
  )
  const title = date
    ? fmtDateShort(date)
    : range
      ? `${fmtDateShort(range.startIso)} → ${fmtDateShort(range.endIso)}`
      : ''

  const clear = () => {
    setDate(null)
    setRange(null)
  }
  const pickDate = (next: string | null, from: AiActivityDrillSourceBlock) => {
    clear()
    if (!next) return
    setDate(next)
    setSource(from)
  }
  const pickRange = (next: AiActivityDayRangeBlock | null, from: AiActivityDrillSourceBlock) => {
    clear()
    if (!next) return
    setRange(next)
    setSource(from)
  }
  /** After another range or filter: back to today, or the last day of a range
   *  that does not reach today, so that the panel always lands as it opens. */
  const reset = (shown?: AiActivityDayRangeBlock | null) => {
    pickDate(initialDrillToday ? anchorDayBlock(wakingDayBlock(new Date()), shown) : null, 'heatmap')
  }

  const [selectedChainKey, setSelectedChainKey] = useState<string | null>(null)
  useEffect(() => {
    setSelectedChainKey(null)
  }, [date, range, deselectNonce])
  useEffect(() => {
    onSelectionChange?.(chains, { label: title, active })
  }, [chains, active, title, onSelectionChange])
  const selectChain = onSelectChain && ((chain: ActivityChain) => {
    setSelectedChainKey(chain.key)
    onSelectChain(chain)
  })

  return { source, date, range, active, chains, title, holds, clear, pickDate, pickRange, reset, selectedChainKey, selectChain }
}
