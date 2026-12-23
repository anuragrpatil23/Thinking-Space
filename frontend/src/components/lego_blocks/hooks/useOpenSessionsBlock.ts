import { useCallback, useEffect, useRef, useState } from 'react'
import { useVisibleIntervalBlock } from '@/components/lego_blocks/hooks/shared/useVisibleIntervalBlock'
import type { ClosedSessionBlock, OpenSessionBlock } from '@/services/orchestrators/openSessionsOrch'
import type { ClaudeSessionStartInputBlock } from '@/services/lego_blocks/units/claudeSessionStartTypesBlock'
import type { ClaudeSessionLeftoversBlock, ClaudeSessionShownBlock, ClaudeSessionStartedBlock, ClaudeSessionStoredBlock } from '@/services/lego_blocks/units/openClaudeSessionTypesBlock'

const LOOK_AGAIN_MS = 10_000
/** Claude Code takes some seconds to start in a new tab. */
const OPENS_WITHIN_MS = 25_000
const LOOK_FOR_NEW_MS = 1_000
// Fetched when asked for: the AI-activity layer is not part of the app's start.
/** What the last look found, so that opening a page again shows it at once. */
let latest: OpenSessionBlock[] | null = null
/** The same list when nothing changed, so that nothing is drawn again. */
const keep = (found: OpenSessionBlock[]): OpenSessionBlock[] =>
  (latest && JSON.stringify(latest) === JSON.stringify(found) ? latest : (latest = found))
const orch = () => import('@/services/orchestrators/openSessionsOrch')

export interface UseOpenSessionsBlock {
  /** False outside the desktop app, where there are no sessions to see. */
  available: boolean
  /** Null until the first look is done. */
  sessions: OpenSessionBlock[] | null
  /** Why the last look failed, in plain words. */
  error: string | null
  reload: () => Promise<void>
  /** Of each idle one, by its id: what closing it now would leave behind, and the memory it holds. It runs git in their folders, so ask once a minute at most. */
  leftovers: () => Promise<Record<string, ClaudeSessionLeftoversBlock>>
  /** Sessions that are not open, by words in their name, first prompt or project. */
  searchClosed: (query: string) => Promise<ClosedSessionBlock[]>
  /** Bring one on screen in iTerm: its tab, or a new one that resumes it. Throws a plain sentence. */
  show: (id: string) => Promise<ClaudeSessionShownBlock>
  /** Close an idle one with its tab, to be opened again by `show`. The app asks the person first; `cancelled` when they say no. Throws a plain sentence when it cannot be. */
  store: (id: string, how?: 'store' | 'close') => Promise<ClaudeSessionStoredBlock>
  /** Start one for a project, to coordinate it or for one of its topics in Threads. The app asks the person first; `cancelled` when they say no. Goes to it when it is open already. */
  start: (input: ClaudeSessionStartInputBlock) => Promise<ClaudeSessionStartedBlock>
  /** After `show` or `start` said `opened-tab`: until the session in that tab is among the open ones, or half a minute at most. Its tab is there before it is. */
  untilOpen: () => Promise<void>
}

/**
 * The Claude Code sessions open on this Mac: which are at work, which wait for
 * the person, and a way to go to one. While the window is on screen it looks
 * again every ten seconds.
 */
export function useOpenSessionsBlock(): UseOpenSessionsBlock {
  const available = Boolean(window.electronAPI?.claudeSessionsList)
  const [sessions, setSessions] = useState<OpenSessionBlock[] | null>(latest)
  const [error, setError] = useState<string | null>(null)
  const newest = useRef(0)

  const reload = useCallback(async () => {
    const mine = ++newest.current
    try {
      const found = await (await orch()).loadOpenSessionsOrch()
      if (mine !== newest.current) return
      setSessions(keep(found))
      setError(null)
    } catch (cause) {
      if (mine === newest.current) setError(cause instanceof Error ? cause.message : String(cause))
    }
  }, [])

  useEffect(() => {
    if (available) void reload()
    return () => { newest.current += 1 }
  }, [available, reload])
  useVisibleIntervalBlock(() => void reload(), available ? LOOK_AGAIN_MS : null)

  const searchClosed = useCallback(async (query: string) =>
    (await orch()).searchClosedSessionsOrch(query, new Set(sessions?.map(session => session.id))), [sessions])
  const leftovers = useCallback(async () => (await orch()).loadSessionLeftoversOrch(), [])
  const show = useCallback(async (id: string) => {
    const shown = await (await orch()).showSessionOrch(id)
    void reload()
    return shown
  }, [reload])

  const store = useCallback(async (id: string, how?: 'store' | 'close') => {
    const stored = await (await orch()).storeSessionOrch(id, how)
    await reload()
    return stored
  }, [reload])

  const start = useCallback(async (input: ClaudeSessionStartInputBlock) => {
    const started = await (await orch()).startSessionOrch(input)
    void reload()
    return started
  }, [reload])

  const untilOpen = useCallback(async () => {
    const before = new Set(latest?.map(session => session.id))
    for (const end = Date.now() + OPENS_WITHIN_MS; Date.now() < end;) {
      await new Promise(resolve => setTimeout(resolve, LOOK_FOR_NEW_MS))
      await reload()
      if (latest?.some(session => !before.has(session.id))) return
    }
  }, [reload])

  return { available, sessions, error, reload, leftovers, searchClosed, show, store, start, untilOpen }
}
