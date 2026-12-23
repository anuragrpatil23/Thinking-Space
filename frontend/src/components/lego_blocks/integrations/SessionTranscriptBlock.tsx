import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'

const ChainTranscriptSlideOverBlock = lazy(() => import('@/components/lego_blocks/integrations/ChainTranscriptSlideOverBlock'))

/**
 * One sitting of an AI session, or several as one, read in full over the page. A sitting is named by its `id` from
 * useNamedSessionsBlock or by its id in the stored records; null shows nothing.
 */
export default function SessionTranscriptBlock({ sittingId, topic, onClose }: {
  sittingId: string | readonly string[] | null
  /** What they are about together; without it, what the first was about. */
  topic?: string
  onClose: () => void
}) {
  const [chain, setChain] = useState<ActivityChain | null>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  const wanted = sittingId === null ? '' : [sittingId].flat().join('\n')
  useEffect(() => {
    let isCurrent = true
    setChain(null)
    if (wanted) {
      void import('@/services/orchestrators/namedSessionsOrch').then((orch) => {
        if (!isCurrent) return
        const found = orch.sittingsChainOrch(wanted.split('\n'), topic)
        setChain(found)
        if (!found) { showTabNoticeBlock({ text: 'That conversation is not on this device any more' }); closeRef.current() }
      })
    }
    return () => { isCurrent = false }
  }, [wanted, topic])
  return chain && <Suspense fallback={null}><ChainTranscriptSlideOverBlock chain={chain} onClose={onClose} /></Suspense>
}
