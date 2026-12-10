import { useCallback, useEffect, useRef, useState } from 'react'
import { onTabDataChangedOrch, type TabUnreadableFileBlock } from '@/services/orchestrators/tabDataOrch'

export type TabLoadStatusBlock = 'loading' | 'ready' | 'error'

export interface TabLoadedBlock<T> {
  /** `loading` only until the first answer; a later reload keeps showing what is there. */
  status: TabLoadStatusBlock
  value: T
  /** Files that exist but could not be read. Show them; never hide or overwrite them. */
  unreadable: TabUnreadableFileBlock[]
  /** Why loading failed, when `status` is `error`. */
  error: string | null
  reload: () => Promise<void>
  /** Change what is shown right away, before the file is written. */
  setValue: (next: T | ((current: T) => T)) => void
}

/**
 * Loads something a tab keeps in the vault and keeps it fresh: again whenever
 * this tab's data is written, and when the window comes back to the front
 * (another device, an agent or Obsidian may have changed the files meanwhile).
 * No timer (docs/contracts/ENERGY.md).
 *
 * Shared by useTabRecordsBlock, useTabLogBlock and useTabSettingsBlock; a tab
 * uses those, not this.
 */
export function useTabLoadedBlock<T>(
  tab: string,
  empty: T,
  load: () => Promise<{ value: T; unreadable: TabUnreadableFileBlock[] }>,
  /** What is being loaded (a folder or file). When it changes, as when another thing is opened, the load starts again. */
  source = '',
): TabLoadedBlock<T> {
  const [status, setStatus] = useState<TabLoadStatusBlock>('loading')
  const [value, setValue] = useState<T>(empty)
  const [unreadable, setUnreadable] = useState<TabUnreadableFileBlock[]>([])
  const [error, setError] = useState<string | null>(null)
  const loadRef = useRef(load)
  loadRef.current = load
  const latestRun = useRef(0)

  const reload = useCallback(async () => {
    latestRun.current += 1
    const run = latestRun.current
    try {
      const loaded = await loadRef.current()
      if (run !== latestRun.current) return
      setValue(loaded.value)
      setUnreadable(loaded.unreadable)
      setError(null)
      setStatus('ready')
    } catch (cause) {
      if (run !== latestRun.current) return
      setError(cause instanceof Error ? cause.message : String(cause))
      setStatus('error')
    }
  }, [])

  useEffect(() => {
    setStatus('loading')
    void reload()
    const stopListening = onTabDataChangedOrch((changedTab) => {
      if (changedTab === tab) void reload()
    })
    const onFront = () => {
      if (document.visibilityState === 'visible') void reload()
    }
    window.addEventListener('focus', onFront)
    document.addEventListener('visibilitychange', onFront)
    return () => {
      stopListening()
      window.removeEventListener('focus', onFront)
      document.removeEventListener('visibilitychange', onFront)
    }
  }, [reload, tab, source])

  return { status, value, unreadable, error, reload, setValue }
}
