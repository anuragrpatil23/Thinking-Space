import { useCallback, useEffect, useRef, useState } from 'react'
import { useVisibleIntervalBlock } from '@/components/lego_blocks/hooks/shared/useVisibleIntervalBlock'
import type { AiLimitsProviderBlock } from '@/services/lego_blocks/units/aiLimitsModelBlock'
import { followClaudeResetDayBlock } from '@/services/lego_blocks/units/storageKeyBlock'
import { addGlobalSyncRefreshListenerBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'

/**
 * What Claude Code's status line currently is. Decides which setup instruction
 * the card can safely show — see `AiLimitsStripBlock`.
 */
export type ClaudeStatusLineModeBlock = 'none' | 'ours' | 'theirs'

interface AiPlanUsageStateBlock {
  providers: AiLimitsProviderBlock[]
  statusLineScriptPath: string
  statusLineMode: ClaudeStatusLineModeBlock
  /**
   * Live clock, ticked once a minute while the window is visible. Countdowns
   * read from it, so they do not sit frozen at the value they had when the
   * data last arrived.
   */
  nowMs: number
  /**
   * The Connect button: point Claude Code's status line at Thinking Space.
   * Resolves false when the settings could not be changed, so the caller can
   * fall back to the command the person can run themselves.
   */
  connectClaude: () => Promise<boolean>
  /** Undo for the Connect button: put the status line back as it was. */
  disconnectClaude: () => Promise<boolean>
}

/**
 * Plan usage for the AI tools installed on this machine.
 *
 * Reads through Electron IPC; on web/iOS there is no local Codex app-server or
 * status-line file to read, so the hook returns nothing and the card hides
 * itself rather than showing an error for a platform where the feature can't
 * exist.
 *
 * No polling timer. A reading is taken on mount, when a limit on screen has come
 * back, whenever the window regains focus — coming back to the app is exactly when a stale figure matters, and it
 * keeps this off a periodic wake (ENERGY.md) — and when the top chrome's
 * Refresh is pressed. That button is the manual refresh for everything on the
 * page; the meters had an "Updated 2m ago · refresh" line of their own first,
 * a second refresh control for one section.
 */
export function useAiPlanUsageBlock(): AiPlanUsageStateBlock {
  const [providers, setProviders] = useState<AiLimitsProviderBlock[]>([])
  const [statusLineScriptPath, setStatusLineScriptPath] = useState('')
  const [statusLineMode, setStatusLineMode] = useState<ClaudeStatusLineModeBlock>('none')
  const [nowMs, setNowMs] = useState(() => Date.now())

  const refresh = useCallback(() => {
    const read = window.electronAPI?.aiPlanUsageRead
    if (!read) return
    void read()
      .then((next) => {
        setProviders(next.providers)
        followClaudeResetDayBlock(next.providers.find(provider => provider.id === 'claude')?.weekly?.resetsAt)
        setStatusLineScriptPath(next.statusLineScriptPath)
        setStatusLineMode(next.statusLineMode)
        setNowMs(Date.now())
      })
      .catch(() => {
        // Main-process read failed. Keep the last good reading rather than
        // blanking the card — a stale figure beats a flicker to empty.
      })
  }, [])

  useEffect(() => {
    refresh()
    const onFocus = (): void => refresh()
    window.addEventListener('focus', onFocus)
    const removeGlobalRefresh = addGlobalSyncRefreshListenerBlock(refresh)
    return () => {
      window.removeEventListener('focus', onFocus)
      removeGlobalRefresh()
    }
  }, [refresh])

  // Minute clock for the displayed times — it re-renders text, and stops while
  // the window is hidden (ENERGY.md). It reads again only when a limit has come
  // back since the last reading, once for each: whoever waits for it with the
  // card on screen would go on seeing the old figure.
  const askedForReset = useRef(0)
  useVisibleIntervalBlock(() => {
    const now = Date.now()
    setNowMs(now)
    const passed = providers
      .flatMap(({ session, weekly }) => [session?.resetsAt ?? 0, weekly?.resetsAt ?? 0])
      .filter(at => at * 1000 <= now)
    const latest = Math.max(0, ...passed)
    if (latest <= askedForReset.current) return
    askedForReset.current = latest
    refresh()
  }, 60_000)

  // Both re-read afterwards whatever the outcome, so the section shows what the
  // settings file actually says rather than what the click hoped for.
  const connectClaude = useCallback(async (): Promise<boolean> => {
    const connect = window.electronAPI?.aiPlanUsageClaudeConnect
    if (!connect) return false
    const result = await connect().catch(() => ({ ok: false }))
    refresh()
    return result.ok
  }, [refresh])

  const disconnectClaude = useCallback(async (): Promise<boolean> => {
    const disconnect = window.electronAPI?.aiPlanUsageClaudeDisconnect
    if (!disconnect) return false
    const result = await disconnect().catch(() => ({ ok: false }))
    refresh()
    return result.ok
  }, [refresh])

  return { providers, statusLineScriptPath, statusLineMode, nowMs, connectClaude, disconnectClaude }
}
