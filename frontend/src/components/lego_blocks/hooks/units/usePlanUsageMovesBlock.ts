import { useState } from 'react'
import { LIMITS_EVERY_MS, useReadSeldomBlock } from '@/components/lego_blocks/hooks/units/useReadSeldomBlock'
import { loadPlanUsageMovesOrch } from '@/services/orchestrators/aiLimitShareOrch'
import { samePlanUsageMovesBlock, type PlanUsageMoveBlock } from '@/services/lego_blocks/units/aiPlanUsageHistoryBlock'

/**
 * Every movement of the weekly plan limits on record, for the plan-usage graph.
 *
 * Empty until the first read lands, and empty for good on a device with no
 * usage capture — the graph then has nothing to draw and its section hides.
 *
 * It reads on mount and when `refreshKey` has changed, some minutes apart; pass the thing
 * whose change means new activity arrived (the chain list).
 */
export function usePlanUsageMovesBlock(refreshKey: unknown): readonly PlanUsageMoveBlock[] {
  const [moves, setMoves] = useState<readonly PlanUsageMoveBlock[]>([])

  // The same history read again keeps the list it had: a new array with the same moves made Plan usage
  // replay its bars on every range change. A failed read keeps the last good list.
  useReadSeldomBlock(refreshKey, LIMITS_EVERY_MS, () => {
    void loadPlanUsageMovesOrch().then(next => setMoves(prev => (samePlanUsageMovesBlock(prev, next) ? prev : next))).catch(() => {})
  })

  return moves
}
