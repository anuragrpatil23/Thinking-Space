import { useEffect, useState } from 'react'
import { useVisibleIntervalBlock } from '@/components/lego_blocks/hooks/shared/useVisibleIntervalBlock'
import type { NamedSessionInfoBlock } from '@/services/orchestrators/namedSessionsOrch'

const LOOK_AGAIN_MS = 60_000
const NONE: Record<string, NamedSessionInfoBlock> = {}
/** The same object when nothing in it changed, so that a quiet look draws nothing. */
const kept = <T,>(current: T, next: T): T => (JSON.stringify(current) === JSON.stringify(next) ? current : next)

/**
 * The AI sessions with these names (`claude -n`, /rename), by name: what each
 * is working on, its project, its files, and whether it is at work right now.
 * A name this computer has no transcript of is absent. While the window is on
 * screen it looks once a minute at who is at work.
 */
export function useNamedSessionsBlock(names: readonly string[]): Record<string, NamedSessionInfoBlock> {
  const [sessions, setSessions] = useState(NONE)
  const key = [...names].sort().join('\n')

  useEffect(() => {
    let isCurrent = true
    // Fetched when asked for: the AI-activity layer is not part of the app's start.
    void import('@/services/orchestrators/namedSessionsOrch')
      .then(orch => orch.loadNamedSessionsOrch(key ? key.split('\n') : []))
      // What is said about a session is an extra; without it the page still works.
      .catch(() => NONE)
      .then((found) => { if (isCurrent) setSessions(current => kept(current, found)) })
    return () => { isCurrent = false }
  }, [key])

  useVisibleIntervalBlock(() => {
    void import('@/services/orchestrators/namedSessionsOrch')
      .then(orch => orch.refreshNamedSessionsOrch(sessions))
      // A load that finished meanwhile knows more than this look does.
      .then(next => setSessions(current => (current === sessions ? kept(current, next) : current)))
      .catch(() => undefined)
  }, key ? LOOK_AGAIN_MS : null)

  return sessions
}
