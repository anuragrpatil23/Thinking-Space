import type { ReactNode } from 'react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import AiEngineStatusCardBlock from '@/components/lego_blocks/units/AiEngineStatusCardBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { formatSyncTimestamp } from '@/components/lego_blocks/units/appShellPartsBlock'
import { type AppSyncStatusBlock } from '@/components/lego_blocks/units/appSyncStatusBlock'
import { getStoredVaultRoot } from '@/services/orchestrators/storageOrch'

const ERRORS_SHOWN = 5

function PartBlock({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="mb-1 flex min-h-7 items-center justify-between gap-3">
        <h3 className="text-body font-semibold text-foreground">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  )
}

function FactBlock({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-6 py-0.5 text-body tabular-nums">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 break-words text-right text-foreground">{children}</span>
    </div>
  )
}

function ProblemBlock({ children }: { children: ReactNode }) {
  return <div className="mt-1.5 space-y-1 break-words rounded-control bg-destructive-vivid/10 px-2.5 py-2 text-label text-destructive-strong">{children}</div>
}

/** How the folder, git and the AI engine stand, in full. Everything is passed in, so the top bar's
 *  status window and a Settings page can both draw it. */
export default function AppSyncStatusDetailsBlock({
  aiEngineStatus, gitActionRunning, gitSyncToolsSupported, lastGitActionSummary, lastGitCommitAt, lastGitPushAt,
  lastSyncAttemptAt, lastSyncSummary, lastSyncedAt, needsVaultSetup, onRebuild, syncActionRunning,
}: AppSyncStatusBlock & { onRebuild: () => void }) {
  const result = lastSyncSummary?.result
  const syncError = lastSyncSummary?.error?.trim()
  const unread = result?.errors ?? []
  const gitError = lastGitActionSummary?.error?.trim()
  const root = getStoredVaultRoot()
  return (
    <div className="space-y-4">
      <PartBlock
        title="Folder"
        action={(
          <Button type="button" size="sm" variant="outline" disabled={Boolean(syncActionRunning || gitActionRunning) || needsVaultSetup} onClick={onRebuild}>
            {syncActionRunning && <APP_ICONS.loading className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
            {syncActionRunning === 'rebuild' ? 'Rebuilding…' : syncActionRunning === 'sync' ? 'Syncing…' : 'Rebuild index'}
          </Button>
        )}
      >
        <FactBlock label="Location"><span className="font-mono text-label">{root || 'Not chosen'}</span></FactBlock>
        <FactBlock label="Last synced">{lastSyncedAt ? new Date(lastSyncedAt * 1000).toLocaleString() : 'Not yet'}</FactBlock>
        <FactBlock label="Last tried">{formatSyncTimestamp(lastSyncAttemptAt)}</FactBlock>
        {lastSyncSummary && <FactBlock label="Last action">{lastSyncSummary.mode === 'sync' ? 'Sync' : 'Rebuild index'}</FactBlock>}
        {result && <FactBlock label="Files">{result.totalFiles.toLocaleString()}, {result.parsedNodes.toLocaleString()} read</FactBlock>}
        {(syncError || unread.length > 0) && (
          <ProblemBlock>
            {syncError && <p>{syncError}</p>}
            {unread.slice(0, ERRORS_SHOWN).map((entry, index) => (
              <p key={`${entry.path}-${index}`}><span className="font-mono">{entry.path}</span>: {entry.error}</p>
            ))}
            {unread.length > ERRORS_SHOWN && <p>and {(unread.length - ERRORS_SHOWN).toLocaleString()} more</p>}
          </ProblemBlock>
        )}
      </PartBlock>
      <PartBlock title="Git">
        {gitSyncToolsSupported ? (
          <>
            <FactBlock label="Last commit">{formatSyncTimestamp(lastGitCommitAt)}</FactBlock>
            <FactBlock label="Last push">{formatSyncTimestamp(lastGitPushAt)}</FactBlock>
            {lastGitActionSummary?.message && <FactBlock label={lastGitActionSummary.mode === 'push' ? 'Push said' : 'Commit said'}>{lastGitActionSummary.message}</FactBlock>}
            {gitError && <ProblemBlock><p>{gitError}</p></ProblemBlock>}
          </>
        ) : <p className="text-body text-muted-foreground">Git works in the desktop app.</p>}
      </PartBlock>
      <PartBlock title="AI engine"><AiEngineStatusCardBlock status={aiEngineStatus} /></PartBlock>
    </div>
  )
}
