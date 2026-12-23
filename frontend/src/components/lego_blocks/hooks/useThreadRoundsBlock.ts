import { useCallback, useEffect, useRef, useState } from 'react'
import { useVisibleIntervalBlock } from '@/components/lego_blocks/hooks/shared/useVisibleIntervalBlock'
import type { ThreadRoundBlock } from '@/services/lego_blocks/units/threadRoundTypesBlock'
import { canSeeThreadRoundsOrch, latestThreadRoundsOrch, listThreadRoundsOrch } from '@/services/orchestrators/threadRoundsOrch'

const LOOK_AGAIN_MS = 10_000
const NO_ROUNDS: ThreadRoundBlock[] = []
const NO_TIMES: Record<number, string> = {}

/** What `read` gives, looked at again while on screen; null reads nothing. The same object while nothing changed. */
function useLookedAt<T>(read: (() => Promise<T>) | null, none: T): T {
  const [found, setFound] = useState<{ read: unknown; value: T }>({ read: null, value: none })
  /** What is asked for now: an answer about the topic before comes to nothing. */
  const current = useRef<unknown>(null)
  const look = useCallback(() => {
    void read?.()
      .then((value) => { if (current.current === read) setFound(known => (known.read === read && JSON.stringify(known.value) === JSON.stringify(value) ? known : { read, value })) })
      // An extra: a look that failed leaves what was there.
      .catch(() => undefined)
  }, [read])
  useEffect(() => { current.current = read; look(); return () => { current.current = null } }, [look, read])
  useVisibleIntervalBlock(look, read ? LOOK_AGAIN_MS : null)
  return found.read === read ? found.value : none
}

/** What sessions showed the person about a topic, oldest first. Null for none; empty where they cannot be seen. */
export function useThreadRoundsBlock(topic: number | null): ThreadRoundBlock[] {
  const read = useCallback(() => listThreadRoundsOrch(topic!), [topic])
  return useLookedAt(topic !== null && canSeeThreadRoundsOrch() ? read : null, NO_ROUNDS)
}

/** When each topic had its latest one, by its number. */
export const useLatestThreadRoundsBlock = (): Record<number, string> => useLookedAt(canSeeThreadRoundsOrch() ? latestThreadRoundsOrch : null, NO_TIMES)
