import { useEffect, useState } from 'react'
import type { SessionSummaryBlock } from '@/services/orchestrators/namedSessionsOrch'

/** By sitting: one that was read does not change while the app is open. */
const kept = new Map<string, SessionSummaryBlock>()

/** The stored title and summary of an AI session's sitting. Undefined until read, null when there is none; never asks a model for one. */
export function useSessionSummaryBlock(sittingId: string): SessionSummaryBlock | null | undefined {
  const [found, setFound] = useState<{ id: string; is: SessionSummaryBlock | null } | null>(null)
  useEffect(() => {
    if (kept.has(sittingId)) return undefined
    let isCurrent = true
    void import('@/services/orchestrators/namedSessionsOrch').then(orch => orch.sessionSummaryOrch(sittingId)).catch(() => null).then((is) => {
      if (is) kept.set(sittingId, is)
      if (isCurrent) setFound({ id: sittingId, is })
    })
    return () => { isCurrent = false }
  }, [sittingId])
  return kept.get(sittingId) ?? (found?.id === sittingId ? found.is : undefined)
}
