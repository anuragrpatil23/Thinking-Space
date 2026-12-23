import { formatTabCountBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import type { SyncRunSummary } from '@/components/lego_blocks/hooks/useVaultSyncBlock'
import type { GitActionSummary } from '@/components/lego_blocks/units/appShellPartsBlock'
import { syncWhenBlock } from '@/components/lego_blocks/units/ui/SyncSheetPartsBlock'

/** How the folder and git stand: what the top bar's menu says in a line, and the status window in full. */
export interface AppSyncStatusBlock {
  gitActionRunning: 'push' | 'commit' | null
  gitSyncToolsSupported: boolean
  lastGitActionSummary: GitActionSummary | null
  lastGitCommitAt: number | null
  lastGitPushAt: number | null
  lastSyncAttemptAt: number | null
  lastSyncSummary: SyncRunSummary | null
  /** Seconds; 0 before the first. */
  lastSyncedAt: number
  needsVaultSetup: boolean
  syncActionRunning: 'sync' | 'rebuild' | null
}

/** One line: what is running, else what went wrong, else when it last synced. */
export function appSyncStatusLineBlock(status: AppSyncStatusBlock): { text: string; bad?: boolean } {
  const { gitActionRunning, lastGitActionSummary, lastSyncSummary, lastSyncedAt, needsVaultSetup, syncActionRunning } = status
  if (needsVaultSetup) return { text: 'No folder chosen yet' }
  if (syncActionRunning) return { text: syncActionRunning === 'sync' ? 'Syncing…' : 'Rebuilding the index…' }
  if (gitActionRunning) return { text: gitActionRunning === 'push' ? 'Pushing…' : 'Committing…' }
  if (lastSyncSummary?.error?.trim()) return { text: 'Last sync failed', bad: true }
  const unread = lastSyncSummary?.result?.errors.length ?? 0
  if (unread > 0) return { text: `${unread.toLocaleString()} ${unread === 1 ? 'file' : 'files'} could not be synced`, bad: true }
  if (lastGitActionSummary?.error?.trim()) return { text: lastGitActionSummary.mode === 'push' ? 'Last git push failed' : 'Last git commit failed', bad: true }
  if (!lastSyncedAt) return { text: 'Not synced yet' }
  const files = lastSyncSummary?.result?.totalFiles
  return { text: `Synced ${syncWhenBlock(new Date(lastSyncedAt * 1000).toISOString())}${files ? ` · ${formatTabCountBlock(files, 'file')}` : ''}` }
}

/** What the last run found, in words: nothing new is a good answer, not "0 read". Null when files failed and nothing else happened. */
export function syncChangesTextBlock({ mode, result }: SyncRunSummary): string | null {
  if (!result) return null
  if (mode === 'rebuild') return `All ${formatTabCountBlock(result.parsedNodes, 'note')} read again`
  const parts = [
    result.parsedNodes > 0 && `${result.parsedNodes.toLocaleString()} new or changed`,
    result.deletedNodes > 0 && `${result.deletedNodes.toLocaleString()} removed`,
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(', ') : result.errors.length > 0 ? null : 'Nothing new'
}
