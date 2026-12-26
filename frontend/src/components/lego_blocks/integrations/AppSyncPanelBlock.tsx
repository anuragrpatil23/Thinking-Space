import { useRef, useState, type RefObject } from 'react'
import AppSyncStatusDialogBlock from '@/components/lego_blocks/integrations/AppSyncStatusDialogBlock'
import ContextMenuBlock, { type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { useUpdateReadyBlock } from '@/components/lego_blocks/hooks/shared/useUpdateReadyBlock'
import { restartForUpdateBlock } from '@/services/lego_blocks/integrations/updateReadyBlock'
import { useAppZoomBlock } from '@/components/lego_blocks/hooks/shared/useAppZoomBlock'
import { appSyncStatusLineBlock, type AppSyncStatusBlock } from '@/components/lego_blocks/units/appSyncStatusBlock'
import { autoCommitLineBlock } from '@/components/lego_blocks/units/autoCommitLineBlock'
import { readAutoCommitBlock } from '@/services/lego_blocks/integrations/autoCommitStateBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import { showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { type AiEngineStatusBlock } from '@/components/lego_blocks/hooks/shared/useAiEngineStatusBlock'
import { aiEngineLineBlock } from '@/services/lego_blocks/integrations/intelligence/aiEngineLineBlock'

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)

/** Under the sync line: how the folder's own push went, and for a file that holds it back what to do with it. */
function autoCommitEntriesBlock(vaultRoot: string): ContextMenuEntryBlock[] {
  const line = autoCommitLineBlock(vaultRoot)
  if (!line) return []
  const [file] = readAutoCommitBlock(vaultRoot).held
  const settle = async (said: string, work: (orch: typeof import('@/services/orchestrators/autoCommitOrch')) => Promise<void> | void) => {
    try {
      await work(await import('@/services/orchestrators/autoCommitOrch'))
      const next = readAutoCommitBlock(vaultRoot).held[0]
      showTabNoticeBlock({ text: next ? `${said} Next: ${next.path.split('/').pop()}, in the … menu.` : `${said} The push follows as soon as the folder is quiet.` })
    } catch (error) {
      showTabNoticeBlock({ text: `.gitignore could not be changed: ${error instanceof Error ? error.message : String(error)}` })
    }
  }
  return [
    { key: 'auto-commit-line', kind: 'note', text: line.text, bad: line.isBad },
    // Git was told of it before: a line in .gitignore would change nothing
    ...(file && !file.isAdded ? [{ key: 'keep-off', label: 'Keep it off GitHub', onClick: () => { void settle('Added to .gitignore.', orch => orch.keepOffGithubOrch(vaultRoot, file)) } }] : []),
    ...(file ? [{ key: 'send-anyway', label: 'Send it anyway', onClick: () => { void settle('It will be sent.', orch => orch.sendAnywayOrch(vaultRoot, file)) } }] : []),
  ]
}

/**
 * The menu behind the top bar's ⋯ button: things to do, and under the sync and AI groups one line
 * saying how each stands. The sync in full is in the window "Sync status…" opens, which this piece
 * draws too, so the startup bundle knows nothing of it. The AI engine in full is at the top of its sheet.
 */
export default function AppSyncPanelBlock({
  menuButtonRef, setSyncPanelOpen, onNewTab, onSearch, runSyncAction, openGitCommitDialog, runGitAction, setAiRunsOpen, onSettings, openDebugPanel,
  aiEngineStatus, debugUnreadCount, ...status
}: AppSyncStatusBlock & {
  menuButtonRef: RefObject<HTMLButtonElement | null>
  setSyncPanelOpen: (open: boolean) => void
  onNewTab: () => void
  onSearch: () => void
  runSyncAction: (mode: 'sync' | 'rebuild') => Promise<void>
  /** Asks for the message first. */
  openGitCommitDialog: () => void
  runGitAction: (mode: 'commit' | 'push') => Promise<void>
  setAiRunsOpen: (open: boolean) => void
  onSettings: () => void
  openDebugPanel: () => void
  aiEngineStatus: AiEngineStatusBlock
  debugUnreadCount: number
}) {
  const [statusOpen, setStatusOpen] = useState(false)
  // A chosen row runs, then the menu closes: for "Sync status…" that must not close the window too.
  const toStatus = useRef(false)
  const close = () => setSyncPanelOpen(false)
  // Shortcuts are shown only where the app gets them: a browser keeps ⌘T and ⌘N for itself.
  const mod = IS_MAC ? '⌘' : 'Ctrl+'
  const desktop = isElectron()
  const zoom = useAppZoomBlock()
  const update = useUpdateReadyBlock()
  const newWindow = desktop ? window.electronAPI?.newWindow : undefined
  const busy = Boolean(status.syncActionRunning || status.gitActionRunning) || status.needsVaultSetup
  const entries: ContextMenuEntryBlock[] = [
    // First, and only while there is one: it is what the dot on the button is about.
    ...(update === 'none' ? [] : [
      { key: 'update', label: update === 'restarting' ? 'Restarting…' : 'Update ready · Restart', disabled: update === 'restarting', onClick: () => { void restartForUpdateBlock() } },
      { key: 'line-0', kind: 'separator' as const },
    ]),
    { key: 'tab', label: 'New tab', detail: desktop ? `${mod}T` : undefined, onClick: onNewTab },
    ...(newWindow ? [{ key: 'window', label: 'New window', detail: `${mod}N`, onClick: () => { void newWindow() } }] : []),
    { key: 'search', label: 'Search', detail: `${mod}K`, onClick: onSearch },
    ...(zoom ? [zoom] : []),
    { key: 'line-1', kind: 'separator' },
    { key: 'sync', label: 'Sync now', disabled: busy, onClick: () => { void runSyncAction('sync') } },
    // Git runs on the computer: the web app has none, so its rows are not there to press
    ...(status.gitSyncToolsSupported ? [
      { key: 'commit', label: 'Git commit…', disabled: busy, onClick: openGitCommitDialog },
      { key: 'push', label: 'Git push', disabled: busy, onClick: () => { void runGitAction('push') } },
    ] : []),
    { key: 'status', label: 'Sync status…', onClick: () => { toStatus.current = true; setStatusOpen(true) } },
    { key: 'sync-line', kind: 'note', ...appSyncStatusLineBlock(status) },
    ...(status.gitSyncToolsSupported ? autoCommitEntriesBlock(getStoredVaultRoot() ?? '') : []),
    { key: 'line-2', kind: 'separator' },
    { key: 'runs', label: 'AI engine and runs', onClick: () => setAiRunsOpen(true) },
    { key: 'ai-line', kind: 'note', ...aiEngineLineBlock(aiEngineStatus) },
    // The whole app's, not the AI's: their own group, last. People look for Settings here too.
    { key: 'line-3', kind: 'separator' },
    { key: 'debug', label: 'Debug console', detail: debugUnreadCount > 0 ? `${debugUnreadCount > 99 ? '99+' : debugUnreadCount} new` : undefined, onClick: openDebugPanel },
    { key: 'settings', label: 'Settings', detail: `${mod},`, onClick: onSettings },
  ]
  if (statusOpen) return <AppSyncStatusDialogBlock {...status} onRebuild={() => { void runSyncAction('rebuild') }} onClose={close} />
  return <ContextMenuBlock entries={entries} position={menuButtonRef} align="end" maxShare={0.6} onClose={() => { if (!toStatus.current) close() }} />
}
