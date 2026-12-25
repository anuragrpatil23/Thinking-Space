import { useEffect, useState } from 'react'
import { useVisibleIntervalBlock } from '@/components/lego_blocks/hooks/shared/useVisibleIntervalBlock'
import type { SessionUnderBlock } from '@/services/orchestrators/sessionsUnderOrch'

const LOOK_AGAIN_MS = 60_000

/**
 * The Claude Code sessions of a name and everyone who was started under it since a moment (ISO), open or
 * ended, each with its last sign of life. Null until it is known, where this device cannot say, and while
 * `lead` or `since` is null. It looks again once a minute while on screen.
 */
export function useSessionsUnderBlock(lead: string | null, since: string | null): SessionUnderBlock[] | null {
  const key = lead && since ? `${lead}\n${since}` : null
  const [found, setFound] = useState<{ key: string; sessions: SessionUnderBlock[] | null } | null>(null)
  const load = (isWanted: () => boolean) => {
    if (!lead || !since || !key) return
    // Fetched when asked for: the AI-activity layer is not part of the app's start.
    void import('@/services/orchestrators/sessionsUnderOrch').then(orch => orch.loadSessionsUnderOrch(lead, since)).then((sessions) => {
      // The same object when nothing in it changed, so that a quiet look draws nothing.
      if (isWanted()) setFound(now => (now?.key === key && JSON.stringify(now.sessions) === JSON.stringify(sessions) ? now : { key, sessions }))
    }).catch(() => undefined)
  }
  useEffect(() => {
    let isCurrent = true
    load(() => isCurrent)
    return () => { isCurrent = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is both of them
  }, [key])
  useVisibleIntervalBlock(() => load(() => true), key ? LOOK_AGAIN_MS : null)
  return found && found.key === key ? found.sessions : null
}
