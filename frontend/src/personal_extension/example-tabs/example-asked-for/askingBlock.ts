import { useMemo } from 'react'
import { useTabLogBlock, useTabRecordsBlock } from '@/components/kit/DataKit'
import { people, requests, voices, type Voice } from './askedBlock'
import { senderOf } from './arrivingBlock'
import { inUse, shippedOf, toFile } from './tellingBlock'

/** Everything the pages read. */
export function useAskingBlock() {
  const asks = useTabRecordsBlock(requests)
  const known = useTabRecordsBlock(people)
  const lines = useTabLogBlock(voices)
  return useMemo(() => {
    const parts = [asks, known, lines]
    const person = (voice: Voice) => known.records.find(entry => entry.id === voice.person)
    return {
      requests: asks.records,
      people: known.records,
      voices: lines.rows,
      heard: lines.rows.filter(voice => inUse(voice) && voice.request),
      waiting: toFile(lines.rows),
      shipped: shippedOf(asks.records, lines.rows, known.records),
      person,
      nameOf: (voice: Voice) => person(voice)?.title ?? (voice.from ? senderOf(voice.from).name : 'Someone'),
      status: parts.some(part => part.status === 'error') ? 'error' as const : parts.some(part => part.status === 'loading') ? 'loading' as const : 'ready' as const,
      error: parts.map(part => part.error).find(Boolean) ?? null,
      unreadable: parts.flatMap(part => part.unreadable),
      reload: async () => { await Promise.all(parts.map(part => part.reload())) },
      save: { requests: asks, people: known, voices: lines },
    }
  }, [asks, known, lines])
}
export type Asking = ReturnType<typeof useAskingBlock>
