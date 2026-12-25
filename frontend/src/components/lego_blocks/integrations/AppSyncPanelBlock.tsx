import { useRef, useState, type RefObject } from 'react'
import AppSyncStatusDialogBlock from '@/components/lego_blocks/integrations/AppSyncStatusDialogBlock'
import ContextMenuBlock, { type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { useAppZoomBlock } from '@/components/lego_blocks/hooks/shared/useAppZoomBlock'
import { appSyncStatusLineBlock, type AppSyncStatusBlock } from '@/components/lego_blocks/units/appSyncStatusBlock'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { type AiEngineStatusBlock } from '@/components/lego_blocks/hooks/shared/useAiEngineStatusBlock'
import { aiEngineLineBlock } from '@/services/lego_blocks/integrations/intelligence/aiEngineLineBlock'

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)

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
  const newWindow = desktop ? window.electronAPI?.newWindow : undefined
  const busy = Boolean(status.syncActionRunning || status.gitActionRunning) || status.needsVaultSetup
  const entries: ContextMenuEntryBlock[] = [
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
