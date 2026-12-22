import { useState, type ReactNode } from 'react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { useVisibleIntervalBlock } from '@/components/lego_blocks/hooks/shared/useVisibleIntervalBlock'
import StatusPartBlock from '@/components/lego_blocks/units/StatusPartBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { WorkspaceFactRowBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { syncChangesTextBlock, type AppSyncStatusBlock } from '@/components/lego_blocks/units/appSyncStatusBlock'
import { shortFolderPathBlock } from '@/services/lego_blocks/units/shortFolderPathBlock'
import { showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { timeAgoBlock } from '@/services/lego_blocks/units/timeAgoBlock'
import { getStoredVaultRoot } from '@/services/orchestrators/storageOrch'

const ERRORS_SHOWN = 5

function ProblemBlock({ children }: { children: ReactNode }) {
  return <div className="mt-1.5 space-y-1 break-words rounded-control bg-destructive-vivid/10 px-2.5 py-2 text-label text-destructive-strong">{children}</div>
}

/** "2 minutes ago", the exact time on hover. */
function WhenBlock({ at, now }: { at: number | null; now: number }) {
  return at ? <span title={new Date(at).toLocaleString()}>{timeAgoBlock(at, now)}</span> : <>Not yet</>
}

/** The folder in one line, the whole path on hover and on the clipboard. */
function FolderPathBlock({ root }: { root: string }) {
  // A browser keeps a handle to the folder, not its path; what is stored then is only a marker.
  if (!/[\\/]/.test(root)) return <>{root ? 'The folder you picked' : 'Not chosen'}</>
  return (
    <span className="inline-flex max-w-full items-center gap-1">
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="-my-1 h-6 w-6 shrink-0 text-muted-foreground"
        aria-label="Copy the full path"
        title="Copy the full path"
        onClick={() => { void navigator.clipboard.writeText(root).then(() => showTabNoticeBlock({ text: 'Path copied' })) }}
      >
        <APP_ICONS.copy className="h-3.5 w-3.5" />
      </Button>
      <span className="min-w-0 truncate" title={root}>{shortFolderPathBlock(root)}</span>
    </span>
  )
}

/** How the folder and git stand, in full. Everything is passed in, so the top bar's status window
 *  and a Settings page can both draw it. */
export default function AppSyncStatusDetailsBlock({
  gitActionRunning, gitSyncToolsSupported, lastGitActionSummary, lastGitCommitAt, lastGitPushAt,
  lastSyncAttemptAt, lastSyncSummary, lastSyncedAt, needsVaultSetup, onRebuild, syncActionRunning,
}: AppSyncStatusBlock & { onRebuild: () => void }) {
  const [now, setNow] = useState(() => Date.now())
  useVisibleIntervalBlock(() => setNow(Date.now()), 30_000)
  const result = lastSyncSummary?.result
  const syncError = lastSyncSummary?.error?.trim()
  const unread = result?.errors ?? []
  const gitError = lastGitActionSummary?.error?.trim()
  const changes = lastSyncSummary && syncChangesTextBlock(lastSyncSummary)
  const syncedAt = lastSyncedAt * 1000
  // Said only when it adds something: the last try did not get through.
  const tried = Boolean(lastSyncAttemptAt && (syncError || unread.length > 0))
  return (
    <div className="space-y-4">
      <StatusPartBlock
        title="Folder"
        action={(
          <Button type="button" size="sm" variant="outline" disabled={Boolean(syncActionRunning || gitActionRunning) || needsVaultSetup} onClick={onRebuild}>
            {syncActionRunning && <APP_ICONS.loading className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
            {syncActionRunning === 'rebuild' ? 'Rebuilding…' : syncActionRunning === 'sync' ? 'Syncing…' : 'Rebuild index'}
          </Button>
        )}
      >
        <WorkspaceFactRowBlock dense label="Location" value={<FolderPathBlock root={getStoredVaultRoot() ?? ''} />} />
        <WorkspaceFactRowBlock dense label="Last synced" value={<WhenBlock at={syncedAt} now={now} />} />
        {tried && <WorkspaceFactRowBlock dense label="Last tried" value={<WhenBlock at={lastSyncAttemptAt} now={now} />} />}
        {result && <WorkspaceFactRowBlock dense label="Files in the folder" value={result.totalFiles.toLocaleString()} />}
        {changes && <WorkspaceFactRowBlock dense label={lastSyncSummary?.mode === 'rebuild' ? 'Last rebuild' : 'Found by the last sync'} value={changes} />}
        {(syncError || unread.length > 0) && (
          <ProblemBlock>
            {syncError && <p>{syncError}</p>}
            {unread.slice(0, ERRORS_SHOWN).map((entry, index) => (
              <p key={`${entry.path}-${index}`}><span className="font-medium">{entry.path}</span>: {entry.error}</p>
            ))}
            {unread.length > ERRORS_SHOWN && <p>and {(unread.length - ERRORS_SHOWN).toLocaleString()} more</p>}
          </ProblemBlock>
        )}
      </StatusPartBlock>
      <StatusPartBlock title="Git">
        {gitSyncToolsSupported ? (
          <>
            <WorkspaceFactRowBlock dense label="Last commit" value={<WhenBlock at={lastGitCommitAt} now={now} />} />
            <WorkspaceFactRowBlock dense label="Last push" value={<WhenBlock at={lastGitPushAt} now={now} />} />
            {lastGitActionSummary?.message && <WorkspaceFactRowBlock dense label={lastGitActionSummary.mode === 'push' ? 'Push said' : 'Commit said'} value={lastGitActionSummary.message} />}
            {gitError && <ProblemBlock><p>{gitError}</p></ProblemBlock>}
          </>
        ) : <p className="text-muted-foreground">Git works in the desktop app.</p>}
      </StatusPartBlock>
    </div>
  )
}
