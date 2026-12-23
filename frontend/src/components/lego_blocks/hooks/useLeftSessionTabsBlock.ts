import { useCallback, useEffect, useState } from 'react'
import { useVisibleIntervalBlock } from '@/components/lego_blocks/hooks/shared/useVisibleIntervalBlock'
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
  return { tabs, show, reload }
}
