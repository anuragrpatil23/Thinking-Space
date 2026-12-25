import { useAiPlanUsageBlock } from '@/components/lego_blocks/hooks/shared/useAiPlanUsageBlock'

export interface PlanWeekBlock {
  /** How much of the week's limit is used. */
  percent: number
  /** When the next week starts, ISO. */
  endsAt: string
  /** When that was read, ISO; null where the plan does not say. Nothing is read while no session works, so it can be hours ago. */
  at: string | null
}

/** Where the week of the person's Claude plan stands; null where that is not known, or the last reading is of a week that has ended. */
export function usePlanWeekBlock(): PlanWeekBlock | null {
  const { providers, nowMs } = useAiPlanUsageBlock()
  const plan = providers.find(provider => provider.id === 'claude')
  const week = plan?.weekly
  return week?.resetsAt && week.resetsAt * 1000 > nowMs ? { percent: week.usedPercent, endsAt: new Date(week.resetsAt * 1000).toISOString(), at: plan?.asOfMs ? new Date(plan.asOfMs).toISOString() : null } : null
}
