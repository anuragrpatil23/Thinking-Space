import { useCallback, useEffect, useState } from 'react'
import { useVisibleIntervalBlock } from '@/components/lego_blocks/hooks/shared/useVisibleIntervalBlock'
import type { LeftTabChoiceBlock } from '@/services/lego_blocks/units/openClaudeSessionTypesBlock'
import type { LeftSessionTabBlock } from '@/services/orchestrators/openSessionsOrch'

// iTerm itself is asked, so not as often as the sessions are looked at.
const LOOK_AGAIN_MS = 60_000
/** What the last look found, so that opening a page again shows it at once. */
let latest: LeftSessionTabBlock[] = []
const orch = () => import('@/services/orchestrators/openSessionsOrch')

export interface UseLeftSessionTabsBlock {
  tabs: LeftSessionTabBlock[]
  /** Bring one on screen in iTerm. Throws a plain sentence when it is gone. */
  show: (id: string) => Promise<void>
  /** The conversations it can have held, the latest first, for one whose own is not known. */
  choices: (id: string) => Promise<LeftTabChoiceBlock[]>
  /** Close one. The app asks the person first; `cancelled` when they say no. Throws a plain sentence when it cannot be. */
  close: (id: string) => Promise<'closed' | 'cancelled'>
  reload: () => Promise<void>
}

/**
 * The iTerm tabs whose Claude Code session has ended, as after a restart, with
 * only an idle shell left. Looked for once a minute while the window is on
 * screen. A look that fails keeps what was found: these are an extra beside
 * the open sessions, which say what is wrong with iTerm.
 */
export function useLeftSessionTabsBlock(): UseLeftSessionTabsBlock {
  const available = Boolean(window.electronAPI?.claudeSessionsLeftTabs)
  const [tabs, setTabs] = useState(latest)
  const reload = useCallback(async () => {
    if (!available) return
    const found = await (await orch()).loadLeftSessionTabsOrch().catch(() => latest)
    if (JSON.stringify(found) !== JSON.stringify(latest)) latest = found
    setTabs(latest)
  }, [available])
  useEffect(() => { void reload() }, [reload])
  useVisibleIntervalBlock(() => void reload(), available ? LOOK_AGAIN_MS : null)
  const show = useCallback(async (id: string) => { await (await orch()).showLeftSessionTabOrch(id) }, [])
  const choices = useCallback(async (id: string) => (await orch()).loadLeftTabChoicesOrch(id), [])
  const close = useCallback(async (id: string) => {
    const did = await (await orch()).closeLeftSessionTabOrch(id)
    if (did === 'closed') {
      // It is gone, so it goes from the list now; asking iTerm for all of them again takes seconds.
      latest = latest.filter(tab => tab.id !== id)
      setTabs(latest)
      void reload()
    }
    return did
  }, [reload])
  return { tabs, show, choices, close, reload }
}
