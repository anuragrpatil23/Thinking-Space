import { useTabSyncBlock } from '@/components/lego_blocks/hooks/useTabSyncBlock'
import type { TabSyncBlock } from '@/services/orchestrators/tabSyncOrch'
import SyncEngineLineBlock, { type SyncLineTabBlock } from './SyncEngineLineBlock'

/**
 * A tab's sync as the sidebar's last line (`sidebarFooter` on TabWorkspaceBlock): how fresh things
 * are, a Sync button, and a sheet with every kind of data, what failed and why, and what came in.
 * Nothing to fill in: it reads the sync the tab declared with defineTabSyncOrch.
 */
export default function TabSyncLineBlock({ sync, extraTabs }: {
  sync: TabSyncBlock
  /** Tabs of the sheet with content of the tab's own (an account's details) */
  extraTabs?: SyncLineTabBlock[]
}) {
  return <SyncEngineLineBlock engine={sync} snap={useTabSyncBlock(sync)} words={sync.words} extraTabs={extraTabs} />
}
