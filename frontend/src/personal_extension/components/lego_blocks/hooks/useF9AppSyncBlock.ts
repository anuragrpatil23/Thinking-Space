// F9 sync, app-wide: whenever the app comes to the front, on any tab, what is
// due is synced. Built not to be felt:
//   - the engine is loaded lazily (it is not part of startup);
//   - the check waits until the app has been in front for a few seconds and the
//     main thread is idle; going to the back again before then cancels it;
//   - the engine itself checks at most every ten minutes.
// "Refresh everything" (the rail icon's menu) is Sync now for yours.
import { useEffect, useState, useSyncExternalStore } from 'react'
import { REFRESH_ALL_EVENT_BLOCK } from '@/services/lego_blocks/units/refreshAllEventBlock'
import type { F9SyncEngineBlock } from '@/personal_extension/services/orchestrators/f9SyncOrch'
import type { SyncSnapshotBlock } from '@/services/orchestrators/syncEngineOrch'
import { registerPrivateF9SyncBlock } from '../units/privatePersonalBlock'
import { useAppFrontTriggerBlock } from '@/components/lego_blocks/hooks/shared/useAppFrontTriggerBlock'

let engine: Promise<F9SyncEngineBlock> | null = null

/**
 * The sync engine with every dataset added: the one place it is put together.
 * Loaded once, on first use, never at startup.
 */
export function loadF9SyncEngineBlock(): Promise<F9SyncEngineBlock> {
  engine ??= Promise.all([
    import('@/personal_extension/services/orchestrators/f9SyncOrch'),
    import('@/personal_extension/services/orchestrators/f9SyncDatasetsOrch'),
  ]).then(async ([{ f9SyncOrch }, { registerF9SyncDatasetsOrch }]) => {
    registerF9SyncDatasetsOrch(f9SyncOrch)
    await registerPrivateF9SyncBlock(f9SyncOrch)
    return f9SyncOrch
  })
  return engine
}

const noSubscribe = () => () => undefined
const noSnapshot = (): SyncSnapshotBlock | null => null

/** The engine and its live state, for anything that shows or starts a sync; null until loaded. */
export function useF9SyncBlock(): { engine: F9SyncEngineBlock | null; snap: SyncSnapshotBlock | null } {
  const [loaded, setLoaded] = useState<F9SyncEngineBlock | null>(null)
  useEffect(() => {
    let live = true
    void loadF9SyncEngineBlock().then((e) => { if (live) setLoaded(e) })
    return () => { live = false }
  }, [])
  const snap = useSyncExternalStore(loaded?.subscribe ?? noSubscribe, loaded?.read ?? noSnapshot)
  return { engine: loaded, snap }
}

export function useF9AppSyncBlock(): void {
  useAppFrontTriggerBlock(() => { void loadF9SyncEngineBlock().then(e => e.syncDue()) })
  useEffect(() => {
    // Desktop only: every dataset fetches through the Electron main process
    if (!window.electronAPI?.isElectron) return
    const onRefreshAll = () => { void loadF9SyncEngineBlock().then(e => e.syncNow('yours')) }
    window.addEventListener(REFRESH_ALL_EVENT_BLOCK, onRefreshAll)
    return () => window.removeEventListener(REFRESH_ALL_EVENT_BLOCK, onRefreshAll)
  }, [])
}
