import { useCallback, useEffect, useState } from 'react'
import type { ThreadRoundBlock } from '@/services/lego_blocks/units/threadRoundBlock'
import { canSeeThreadRoundsOrch, latestThreadRoundsOrch, listThreadRoundsOrch, watchThreadRoundsOrch } from '@/services/orchestrators/threadRoundsOrch'

const NO_ROUNDS: ThreadRoundBlock[] = []
const NO_TIMES: Record<number, string> = {}

/** What `read` gives, read again when a round is written; null reads nothing. The same object while nothing changed. */
function useWatched<T>(read: (() => Promise<T>) | null, none: T): T {
  const [found, setFound] = useState<{ read: unknown; value: T }>({ read: null, value: none })
  useEffect(() => {
    if (!read) return
    let isCurrent = true
    const look = () => {
      void read()
        .then((value) => { if (isCurrent) setFound(known => (known.read === read && JSON.stringify(known.value) === JSON.stringify(value) ? known : { read, value })) })
        // An extra: a look that failed leaves what was there.
        .catch(() => undefined)
    }
    look()
    const stop = watchThreadRoundsOrch(look)
    return () => { isCurrent = false; stop() }
  }, [read])
  return found.read === read ? found.value : none
}

/** What sessions showed the person about a topic, oldest first. Null for none; empty where they cannot be seen. */
export function useThreadRoundsBlock(topic: number | null): ThreadRoundBlock[] {
  const read = useCallback(() => listThreadRoundsOrch(topic!), [topic])
  return useWatched(topic !== null && canSeeThreadRoundsOrch() ? read : null, NO_ROUNDS)
}

/** When each topic had its latest one, by its number. */
export const useLatestThreadRoundsBlock = (): Record<number, string> => useWatched(canSeeThreadRoundsOrch() ? latestThreadRoundsOrch : null, NO_TIMES)
