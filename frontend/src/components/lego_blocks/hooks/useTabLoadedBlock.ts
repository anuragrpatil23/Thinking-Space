import { useCallback, useEffect, useRef, useState } from 'react'
import { onTabDataChangedOrch, type TabUnreadableFileBlock } from '@/services/orchestrators/tabDataOrch'
import { peekTabCacheBlock, readTabCacheBlock, tabCacheKeyBlock, writeTabCacheBlock } from '@/services/lego_blocks/integrations/tabCacheStoreBlock'

export type TabLoadStatusBlock = 'loading' | 'ready' | 'error'

export interface TabLoadedBlock<T> {
  /** `loading` only until the first answer; a later reload keeps showing what is there. */
  status: TabLoadStatusBlock
  value: T
  /** True while `value` is the last answer kept on this device and the vault has not answered yet. */
  fromCache: boolean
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
 * Opens with the last answer kept on this device (tabCacheStoreBlock), when
 * there is one, and reads the vault straight after: the vault always wins, and
 * what it says is kept for next time. Nothing a tab does is needed for this.
 *
 * Shared by useTabRecordsBlock, useTabLogBlock, useTabJournalBlock and
 * useTabSettingsBlock; a tab uses those, not this.
 */
export function useTabLoadedBlock<T>(
  tab: string,
  empty: T,
  load: () => Promise<{ value: T; unreadable: TabUnreadableFileBlock[] }>,
  /** What is being loaded (a folder or file). When it changes, as when another thing is opened, the load starts again. */
  source = '',
  /** Which kind of answer this is (records, log, journal, settings), for the device cache key. */
  kind = 'data',
): TabLoadedBlock<T> {
  const cacheKey = tabCacheKeyBlock(tab, `${kind}:${source}`)
  const [first] = useState(() => peekTabCacheBlock<T>(cacheKey))
  const [status, setStatus] = useState<TabLoadStatusBlock>(first ? 'ready' : 'loading')
  const [value, setValue] = useState<T>(first ? first.value : empty)
  const [fromCache, setFromCache] = useState(Boolean(first))
  const cacheKeyRef = useRef(cacheKey)
  cacheKeyRef.current = cacheKey
  const [unreadable, setUnreadable] = useState<TabUnreadableFileBlock[]>([])
  const [error, setError] = useState<string | null>(null)
  // Whether the vault has answered since the thing being loaded last changed.
  const vaultAnswered = useRef(false)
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
      setFromCache(false)
      vaultAnswered.current = true
      void writeTabCacheBlock(cacheKeyRef.current, tab, loaded.value)
    } catch (cause) {
      if (run !== latestRun.current) return
      setError(cause instanceof Error ? cause.message : String(cause))
      setStatus('error')
    }
  }, [tab])

  useEffect(() => {
    vaultAnswered.current = false
    let stopCacheRead = () => {}
    const kept = peekTabCacheBlock<T>(cacheKey)
    if (kept) {
      setValue(kept.value)
      setStatus('ready')
      setFromCache(true)
    } else {
      setStatus('loading')
      // From the device store: shown only if the vault has not answered first.
      let current = true
      stopCacheRead = () => { current = false }
      void readTabCacheBlock<T>(cacheKey).then((stored) => {
        if (!stored || !current || vaultAnswered.current) return
        setValue(stored.value)
        setStatus(now => (now === 'loading' ? 'ready' : now))
        setFromCache(true)
      })
    }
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
      stopCacheRead()
      stopListening()
      window.removeEventListener('focus', onFront)
      document.removeEventListener('visibilitychange', onFront)
    }
  }, [reload, tab, source, cacheKey])

  return { status, value, fromCache, unreadable, error, reload, setValue }
}
