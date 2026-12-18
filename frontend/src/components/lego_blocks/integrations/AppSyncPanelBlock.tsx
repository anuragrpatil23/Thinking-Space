import { type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import { createPortal } from 'react-dom'
import { Bug, Loader2, Sparkles } from 'lucide-react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import AiEngineStatusCardBlock from '@/components/lego_blocks/units/AiEngineStatusCardBlock'
import { getStoredVaultRoot } from '@/services/orchestrators/storageOrch'
import { type SyncPanelAnchor, formatSyncTimestamp, type GitActionSummary } from '@/components/lego_blocks/units/appShellPartsBlock'
import { type AiEngineStatusBlock } from '@/components/lego_blocks/hooks/shared/useAiEngineStatusBlock'
import { type SyncRunSummary } from '@/components/lego_blocks/hooks/useVaultSyncBlock'

/** The shell's Sync panel (vault sync, git, AI engine, debug), moved out of App.tsx unchanged (2026-12-18). */
export default function AppSyncPanelBlock({
  aiEngineStatus,
  debugUnreadCount,
  gitActionRunning,
  gitSyncToolsSupported,
  lastGitActionSummary,
  lastGitCommitAt,
  lastGitPushAt,
  lastSyncAttemptAt,
  lastSyncSummary,
  lastSyncedAt,
  needsVaultSetup,
  openDebugPanel,
  openGitCommitDialog,
  runGitAction,
  runSyncAction,
  setAiRunsOpen,
  setSyncPanelOpen,
  syncActionRunning,
  syncPanelAnchor,
  syncPanelOpen,
  syncPanelRef,
}: {
  aiEngineStatus: AiEngineStatusBlock
  debugUnreadCount: number
  gitActionRunning: "push" | "commit" | null
  gitSyncToolsSupported: boolean
  lastGitActionSummary: GitActionSummary | null
  lastGitCommitAt: number | null
  lastGitPushAt: number | null
  lastSyncAttemptAt: number | null
  lastSyncSummary: SyncRunSummary | null
  lastSyncedAt: number
  needsVaultSetup: boolean
  openDebugPanel: () => void
  openGitCommitDialog: () => void
  runGitAction: (mode: "commit" | "push", commitMessageInput?: string | null) => Promise<void>
  runSyncAction: (mode: "sync" | "rebuild", options?: { source?: "topbar" | "background"; }) => Promise<void>
  setAiRunsOpen: Dispatch<SetStateAction<boolean>>
  setSyncPanelOpen: Dispatch<SetStateAction<boolean>>
  syncActionRunning: "sync" | "rebuild" | null
  syncPanelAnchor: SyncPanelAnchor
  syncPanelOpen: boolean
  syncPanelRef: MutableRefObject<HTMLDivElement | null>
}) {
  return (
    <>
    {syncPanelOpen && createPortal(
      <div
        ref={syncPanelRef}
        className="ltm-popover fixed z-[80] w-[380px] rounded-xl p-3 text-sm text-card-foreground [-webkit-app-region:no-drag]"
        style={{
          top: `${syncPanelAnchor.top}px`,
          right: `${syncPanelAnchor.right}px`,
          backgroundColor: 'hsl(var(--card))',
          opacity: 1,
          filter: 'none',
          backdropFilter: 'none',
          WebkitBackdropFilter: 'none',
          mixBlendMode: 'normal',
        }}
      >
        <p className="text-label font-medium text-muted-foreground">Sync</p>
        <div className="mt-3 space-y-3">
          <div className="space-y-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!!syncActionRunning || !!gitActionRunning || needsVaultSetup}
              className="w-full justify-start border-transparent bg-card text-foreground hover:bg-muted disabled:border-transparent disabled:bg-card disabled:text-muted-foreground"
              onClick={() => { void runSyncAction('sync') }}
            >
              {syncActionRunning === 'sync' ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
              Sync Folder
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!!syncActionRunning || !!gitActionRunning || needsVaultSetup}
              className="w-full justify-start border-transparent bg-card text-foreground hover:bg-muted disabled:border-transparent disabled:bg-card disabled:text-muted-foreground"
              onClick={() => { void runSyncAction('rebuild') }}
            >
              {syncActionRunning === 'rebuild' ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
              Rebuild Index + Cache
            </Button>

            <div className="rounded-lg bg-muted/40 p-2 text-caption">
              <p className="text-muted-foreground">Sync Folder Root</p>
              <p className="truncate font-mono text-foreground">
                {(() => {
                  const root = getStoredVaultRoot() || ''
                  if (!root) return 'Not configured'
                  return root
                })()}
              </p>
              <p className="mt-1 text-muted-foreground">
                Last Successful Sync:{' '}
                <span className="text-foreground">
                  {lastSyncedAt
                    ? new Date(lastSyncedAt * 1000).toLocaleString()
                    : (lastSyncSummary?.result?.errors.length ?? 0) > 0
                      ? 'No successful sync yet (latest sync had errors)'
                      : 'No successful sync yet'}
                </span>
              </p>
              <p className="text-muted-foreground">
                Last Sync Attempt: <span className="text-foreground">{formatSyncTimestamp(lastSyncAttemptAt)}</span>
              </p>
              {lastSyncSummary && (
                <>
                  <p className="mt-1 text-muted-foreground">
                    Last Action: <span className="text-foreground">{lastSyncSummary.mode === 'sync' ? 'Sync Folder' : 'Rebuild Index + Cache'}</span>
                  </p>
                  {lastSyncSummary.result ? (
                    <>
                      <p className="text-muted-foreground">
                        Files: <span className="text-foreground">{lastSyncSummary.result.totalFiles}</span> · Parsed:{' '}
                        <span className="text-foreground">{lastSyncSummary.result.parsedNodes}</span> · Errors:{' '}
                        <span className="text-foreground">{lastSyncSummary.result.errors.length}</span>
                      </p>
                    </>
                  ) : null}
                </>
              )}
            </div>
          </div>

          <div className="my-1 h-px bg-border" />

          <div className="space-y-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!!syncActionRunning || !!gitActionRunning || needsVaultSetup || !gitSyncToolsSupported}
              className="w-full justify-start border-transparent bg-card text-foreground hover:bg-muted disabled:border-transparent disabled:bg-card disabled:text-muted-foreground"
              onClick={openGitCommitDialog}
            >
              {gitActionRunning === 'commit' ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
              Git Commit
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!!syncActionRunning || !!gitActionRunning || needsVaultSetup || !gitSyncToolsSupported}
              className="w-full justify-start border-transparent bg-card text-foreground hover:bg-muted disabled:border-transparent disabled:bg-card disabled:text-muted-foreground"
              onClick={() => { void runGitAction('push') }}
            >
              {gitActionRunning === 'push' ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
              Git Push
            </Button>
            {!gitSyncToolsSupported && (
              <p className="px-1 text-caption text-muted-foreground">Git only supported in Electron desktop app.</p>
            )}

            <div className="rounded-lg bg-muted/40 p-2 text-caption">
              <p className="text-muted-foreground">
                Last Git Commit: <span className="text-foreground">{formatSyncTimestamp(lastGitCommitAt)}</span>
              </p>
              <p className="text-muted-foreground">
                Last Git Push: <span className="text-foreground">{formatSyncTimestamp(lastGitPushAt)}</span>
              </p>
              {lastGitActionSummary && (
                <p className="mt-1 text-muted-foreground">
                  Last Git Action:{' '}
                  <span className="text-foreground">
                    {lastGitActionSummary.mode === 'commit' ? 'Commit' : 'Push'}
                  </span>
                  {' · '}
                  <span className="text-foreground">
                    {formatSyncTimestamp(lastGitActionSummary.finishedAt)}
                  </span>
                  {lastGitActionSummary.message ? (
                    <>
                      {' · '}
                      <span>{lastGitActionSummary.message}</span>
                    </>
                  ) : null}
                </p>
              )}
            </div>
          </div>

          <div className="my-1 h-px bg-border" />

          <div className="space-y-2">
            <p className="text-label font-medium text-muted-foreground">AI</p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="w-full justify-start border-transparent bg-card text-foreground hover:bg-muted"
              onClick={() => {
                setSyncPanelOpen(false)
                setAiRunsOpen(true)
              }}
            >
              <Sparkles className="mr-1.5 h-3.5 w-3.5" />
              AI Runs
              {aiEngineStatus.running + aiEngineStatus.queued > 0 && (
                <span className="ml-auto text-micro tabular-nums text-muted-foreground">
                  {aiEngineStatus.running} ▸ {aiEngineStatus.queued}
                </span>
              )}
            </Button>
            <AiEngineStatusCardBlock status={aiEngineStatus} />
          </div>

          <div className="my-1 h-px bg-border" />

          <div className="space-y-2">
            <p className="text-label font-medium text-muted-foreground">Developer</p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="w-full justify-start border-transparent bg-card text-foreground hover:bg-muted"
              onClick={() => {
                setSyncPanelOpen(false)
                openDebugPanel()
              }}
            >
              <Bug className="mr-1.5 h-3.5 w-3.5" />
              Debug Console
              {debugUnreadCount > 0 && (
                <span className="ml-auto flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive-vivid px-1 text-nano font-bold text-white">
                  {debugUnreadCount > 99 ? '99+' : debugUnreadCount}
                </span>
              )}
            </Button>
          </div>

          {(() => {
            const syncActionError = lastSyncSummary?.error?.trim()
            const syncEntryErrors = lastSyncSummary?.result?.errors ?? []
            const gitError = lastGitActionSummary?.error?.trim()
            const hasAnyError = Boolean(syncActionError || gitError || syncEntryErrors.length > 0)
            if (!hasAnyError) return null

            return (
              <div className="rounded-md bg-destructive-vivid/10 p-2 text-micro text-destructive-strong">
                {(syncActionError || syncEntryErrors.length > 0) && (
                  <div>
                    <p className="font-medium">Sync errors</p>
                    <div className="mt-1 space-y-1">
                      {syncActionError ? <p>{syncActionError}</p> : null}
                      {syncEntryErrors.slice(0, 5).map((entry, idx) => (
                        <p key={`${entry.path}-${idx}`} className="leading-tight">
                          <span className="font-mono">{entry.path}</span>: {entry.error}
                        </p>
                      ))}
                      {syncEntryErrors.length > 5 ? (
                        <p>+{syncEntryErrors.length - 5} more sync errors</p>
                      ) : null}
                    </div>
                  </div>
                )}
                {gitError && (
                  <div className="mt-2">
                    <p className="font-medium">Git errors</p>
                    <div className="mt-1 space-y-1">
                      <p>{gitError}</p>
                    </div>
                  </div>
                )}
              </div>
            )
          })()}
        </div>
      </div>,
      document.body,
    )}
    </>
  )
}
