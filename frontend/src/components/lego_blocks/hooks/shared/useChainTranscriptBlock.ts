import { useEffect, useState } from 'react'
import {
  getChainSessionTranscriptsBlock,
  type ChainSessionTranscriptBlock,
} from '@/services/lego_blocks/integrations/getChainTranscriptBlock'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'

/** The transcripts of a chain's sessions, and which of them is being read. */
export function useChainTranscriptBlock(
  chain: ActivityChain | null,
  /** Another chain opens. The same function for as long as the reader is there. */
  onNewChain: () => void,
) {
  const [parts, setParts] = useState<ChainSessionTranscriptBlock[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  /** `'all'` or a 1-based session index. Resets with the chain. */
  const [selected, setSelected] = useState<'all' | number>('all')

  useEffect(() => {
    if (!chain) {
      setParts(null)
      setError(null)
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    setParts(null)
    setSelected('all')
    onNewChain()
    getChainSessionTranscriptsBlock(chain)
      .then(next => { if (!cancelled) setParts(next) })
      .catch(err => { if (!cancelled) setError(err instanceof Error ? err.message : String(err)) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [chain, onNewChain])

  return { parts, error, loading, selected, setSelected }
}
