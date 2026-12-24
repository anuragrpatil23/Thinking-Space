import { useState } from 'react'
import { LIMITS_EVERY_MS, useReadSeldomBlock } from '@/components/lego_blocks/hooks/units/useReadSeldomBlock'
import { loadSessionLimitSharesOrch } from '@/services/orchestrators/aiLimitShareOrch'
import type { SessionLimitShareBlock } from '@/services/lego_blocks/units/aiLimitShareBlock'

/**
 * Each sitting's share of the plan's session and weekly limits, keyed by
 * session id.
 *
 * Empty until the first read lands, and empty for good on a device with no
 * usage capture — callers render nothing for a session that is not in the map,
 * which is the honest reading of "never measured".
 *
 * It reads on mount and when `refreshKey` has changed, some minutes apart; pass the thing
 * whose change means new activity arrived (the chain list).
 */
export function useSessionLimitSharesBlock(
  refreshKey: unknown,
): ReadonlyMap<string, SessionLimitShareBlock> {
  const [shares, setShares] = useState<ReadonlyMap<string, SessionLimitShareBlock>>(
    () => new Map(),
  )

  // A failed read keeps the last good map; it must not blank the rows.
  useReadSeldomBlock(refreshKey, LIMITS_EVERY_MS, () => { void loadSessionLimitSharesOrch().then(setShares).catch(() => {}) })

  return shares
}
