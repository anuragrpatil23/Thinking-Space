// Keeps tabs up to date while they are closed. Mounted once, at the top of the app; draws nothing.
// When the app comes to the front (never on a timer: docs/contracts/ENERGY.md) each sync is asked
// for what is due, one after another, and its code is loaded only then. "Refresh everything" asks
// them too. A tab joins by giving `sync` in its tab.tsx; code in the owner's private folder that is
// not a tab, by a file ending in `.backgroundSync.ts` whose default export is a BackgroundSyncBlock
// and whose name before that is the id its switch is kept under.
import { useEffect } from 'react'
import { useAppFrontTriggerBlock } from '@/components/lego_blocks/hooks/shared/useAppFrontTriggerBlock'
import { PERSONAL_TABS_BLOCK } from '@/components/lego_blocks/units/personalTabsBlock'
import { eachBackgroundSyncBlock, type BackgroundSyncBlock as BackgroundSync, type BackgroundSyncSourceBlock } from '@/services/lego_blocks/units/backgroundSyncBlock'
import { logWarn } from '@/services/lego_blocks/units/debugLogBlock'
import { REFRESH_ALL_EVENT_BLOCK } from '@/services/lego_blocks/units/refreshAllEventBlock'

const FOUND = import.meta.glob<{ default: BackgroundSync }>('/src/personal_extension/**/*.backgroundSync.ts')

const SOURCES: BackgroundSyncSourceBlock[] = [
  ...PERSONAL_TABS_BLOCK.flatMap(tab => (tab.sync ? [{ id: tab.id, load: async () => (await tab.sync!()).default }] : [])),
  ...Object.entries(FOUND).map(([path, load]) => ({
    id: (path.split('/').pop() as string).replace('.backgroundSync.ts', ''),
    load: async () => (await load()).default,
  })),
]

const report = (id: string, error: unknown) =>
  logWarn(`${id} could not sync in the background`, error instanceof Error ? error.message : String(error), 'backgroundSync')

const due = () => { void eachBackgroundSyncBlock(SOURCES, sync => sync.syncDue(), report) }

export default function BackgroundSyncBlock() {
  useAppFrontTriggerBlock(due)
  useEffect(() => {
    // Desktop only, like the check above: elsewhere a tab syncs while it is open
    if (!window.electronAPI?.isElectron) return
    const all = () => { void eachBackgroundSyncBlock(SOURCES, async (sync) => { void sync.refresh().catch(error => report(sync.id, error)) }, report) }
    window.addEventListener(REFRESH_ALL_EVENT_BLOCK, all)
    return () => window.removeEventListener(REFRESH_ALL_EVENT_BLOCK, all)
  }, [])
  return null
}
