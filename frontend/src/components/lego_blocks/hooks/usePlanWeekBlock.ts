import { useAiPlanUsageBlock } from '@/components/lego_blocks/hooks/shared/useAiPlanUsageBlock'

export interface PlanWeekBlock {
  /** How much of the week's limit is used. */
  percent: number
  /** When the next week starts, ISO. */
  endsAt: string
}

/** Where the week of the person's Claude plan stands; null where that is not known, or the last reading is of a week that has ended. */
export function usePlanWeekBlock(): PlanWeekBlock | null {
  const { providers, nowMs } = useAiPlanUsageBlock()
  const week = providers.find(provider => provider.id === 'claude')?.weekly
  return week?.resetsAt && week.resetsAt * 1000 > nowMs ? { percent: week.usedPercent, endsAt: new Date(week.resetsAt * 1000).toISOString() } : null
}
