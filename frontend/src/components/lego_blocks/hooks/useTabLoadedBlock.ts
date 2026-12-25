import { useEffect, useRef } from 'react'
import { useKeptLoadBlock } from '@/components/lego_blocks/hooks/shared/useKeptLoadBlock'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { onTabDataChangedOrch, type TabUnreadableFileBlock } from '@/services/orchestrators/tabDataOrch'
import { peekTabCacheBlock, readTabCacheBlock, tabCacheKeyBlock, writeTabCacheBlock } from '@/services/lego_blocks/integrations/tabCacheStoreBlock'

const NONE: TabUnreadableFileBlock[] = []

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
 * A tab behind another place does that once it is shown. No timer (docs/contracts/ENERGY.md).
 *
 * Opens with the last answer kept on this device (tabCacheStoreBlock), when
 * there is one, and reads the vault straight after: the vault always wins, and
 * what it says is kept for next time. Nothing a tab does is needed for this.
 *
 * Shared by useTabRecordsBlock, useTabLogBlock, useTabJournalBlock and
 * useTabSettingsBlock; a tab uses those, and useTabLoadBlock for anything else.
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
  const { status, value, fromCache, extra, error, reload, setValue } = useKeptLoadBlock<T, TabUnreadableFileBlock[]>({
    cacheKey: tabCacheKeyBlock(tab, `${kind}:${source}`),
    first: empty,
    load: async () => {
      const loaded = await load()
      return { value: loaded.value, extra: loaded.unreadable }
    },
    kept: { peek: peekTabCacheBlock, read: readTabCacheBlock, write: (key, next) => { void writeTabCacheBlock(key, tab, next) } },
  })

  // The window and the page both tell of one return: one look answers both.
  const looking = useRef(false)
  const isStale = useRef(false)
  const onFront = useRef(() => {})
  const isShown = useRouteActivityListenerBlock((shown) => { if (shown && isStale.current) onFront.current() })
  onFront.current = () => {
    isStale.current = !isShown.current
    if (isStale.current || looking.current) return
    looking.current = true
    void reload().finally(() => { looking.current = false })
  }

  useEffect(() => {
    const stopListening = onTabDataChangedOrch((changedTab) => {
      if (changedTab === tab) void reload()
    })
    const front = () => { if (document.visibilityState === 'visible') onFront.current() }
    window.addEventListener('focus', front)
    document.addEventListener('visibilitychange', front)
    return () => {
      stopListening()
      window.removeEventListener('focus', front)
      document.removeEventListener('visibilitychange', front)
    }
  }, [reload, tab])

  return { status, value, fromCache, unreadable: extra ?? NONE, error, reload, setValue }
}
