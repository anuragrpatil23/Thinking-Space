import type { AiEngineStatusBlock } from '@/components/lego_blocks/hooks/shared/useAiEngineStatusBlock'
import type { SyncRunSummary } from '@/components/lego_blocks/hooks/useVaultSyncBlock'
import type { GitActionSummary } from '@/components/lego_blocks/units/appShellPartsBlock'
import { syncWhenBlock } from '@/components/lego_blocks/units/ui/SyncSheetPartsBlock'

/** How the folder, git and the AI engine stand: what the top bar's menu says in a line, and the status window in full. */
export interface AppSyncStatusBlock {
  aiEngineStatus: AiEngineStatusBlock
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
  return { text: `Synced ${syncWhenBlock(new Date(lastSyncedAt * 1000).toISOString())}${files ? ` · ${files.toLocaleString()} files` : ''}` }
}
