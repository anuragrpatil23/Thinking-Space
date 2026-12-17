import { Suspense, lazy, useEffect, useState } from 'react'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'

const ChainTranscriptSlideOverBlock = lazy(() => import('@/components/lego_blocks/integrations/ChainTranscriptSlideOverBlock'))

/** One sitting of an AI session, read in full, over the page. `sittingId` comes from useNamedSessionsBlock; null shows nothing. */
export default function SessionTranscriptBlock({ sittingId, onClose }: { sittingId: string | null; onClose: () => void }) {
  const [chain, setChain] = useState<ActivityChain | null>(null)
  useEffect(() => {
    let isCurrent = true
    setChain(null)
    if (sittingId) {
      void import('@/services/orchestrators/namedSessionsOrch').then((orch) => { if (isCurrent) setChain(orch.sittingChainOrch(sittingId)) })
    }
    return () => { isCurrent = false }
  }, [sittingId])
  return chain && <Suspense fallback={null}><ChainTranscriptSlideOverBlock chain={chain} onClose={onClose} /></Suspense>
}
