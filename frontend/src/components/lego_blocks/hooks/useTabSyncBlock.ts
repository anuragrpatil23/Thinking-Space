import { useEffect, useSyncExternalStore } from 'react'
import type { SyncSnapshotBlock } from '@/services/orchestrators/syncEngineOrch'
import { followTabSyncOrch, type TabSyncBlock } from '@/services/orchestrators/tabSyncOrch'

/**
 * A tab's sync, live, and kept going while the tab is open: what is due is fetched when it opens
 * and when the window comes back to the front, and a thing added in the tab is fetched at once.
 * TabSyncLineBlock does this already; use the hook where a page itself shows how fresh something is.
 */
export function useTabSyncBlock(sync: TabSyncBlock): SyncSnapshotBlock {
  useEffect(() => {
    const check = () => { if (document.visibilityState === 'visible') void sync.syncDue() }
    check()
    document.addEventListener('visibilitychange', check)
    const unfollow = followTabSyncOrch(sync)
    return () => {
      document.removeEventListener('visibilitychange', check)
      unfollow()
    }
  }, [sync])
  return useSyncExternalStore(sync.subscribe, sync.read)
}
