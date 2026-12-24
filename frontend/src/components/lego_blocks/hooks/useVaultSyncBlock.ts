import { useCallback, useEffect, useState } from 'react'
import type { SyncResult } from '@/services/lego_blocks/integrations/vaultNoteIndexerBlock'
import { setAppReportBlock } from '@/services/lego_blocks/units/appReportsBlock'
import { dispatchGlobalSyncRefreshBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import { startVaultLiveRefresh } from '@/services/orchestrators/vaultLiveRefreshOrch'
import { finishMovedLinksOrch } from '@/services/orchestrators/movedPathReferencesOrch'
import { startReadingNotesOnceOrch } from '@/services/orchestrators/readNotesOnceOrch'
import { fullSync, getLastSyncTimestamp, setLastSyncTimestamp, smartSync } from '@/services/orchestrators/vaultSyncOrch'

export interface SyncRunSummary {
  mode: 'sync' | 'rebuild'
  finishedAt: number
  result?: SyncResult
  error?: string
}

export interface UseVaultSyncBlock {
  /** The sync started with `runSyncAction` that is running now. */
  syncActionRunning: 'sync' | 'rebuild' | null
  /** Seconds. When the whole vault was last looked at; 0 before the first time. */
  lastSyncedAt: number
  /** Milliseconds. Set by whole-vault syncs only, not by updates of a few files:
   *  the scheduled sync counts from it, and those updates do not stand in for one. */
  lastSyncAttemptAt: number | null
  lastSyncSummary: SyncRunSummary | null
  runSyncAction: (mode: 'sync' | 'rebuild', options?: { source?: 'topbar' | 'background' }) => Promise<void>
  /** The folder came back, or is in another place: the sync and the watch of the start, once more. */
  startSyncAgain: () => void
}

/**
 * Keeps the index in step with the vault for as long as the app is open: one sync
 * at the start, live refresh after it, and the sync and rebuild actions. The first
 * two run in one window only, the background authority.
 */
export function useVaultSyncBlock({ needsVaultSetup, isBackgroundAuthority }: {
  needsVaultSetup: boolean
  isBackgroundAuthority: boolean
}): UseVaultSyncBlock {
  const [turn, setTurn] = useState(0)
  const startSyncAgain = useCallback(() => setTurn(last => last + 1), [])
  const [syncActionRunning, setSyncActionRunning] = useState<'sync' | 'rebuild' | null>(null)
  const [lastSyncedAt, setLastSyncedAt] = useState(() => getLastSyncTimestamp())
  const [lastSyncAttemptAt, setLastSyncAttemptAt] = useState<number | null>(null)
  const [lastSyncSummary, setLastSyncSummary] = useState<SyncRunSummary | null>(null)

  useEffect(() => { setAppReportBlock({ unreadFiles: lastSyncSummary?.result?.errors ?? [] }) }, [lastSyncSummary])
  // Another window than the one that syncs cannot tell, and does not wait
  const indexWasRead = lastSyncedAt > 0 || lastSyncAttemptAt !== null || !isBackgroundAuthority
  useEffect(() => { setAppReportBlock({ indexWasRead }) }, [indexWasRead])

  const runSyncAction = useCallback(async (
    mode: 'sync' | 'rebuild',
    options?: { source?: 'topbar' | 'background' },
  ) => {
    if (needsVaultSetup || syncActionRunning) return
    setSyncActionRunning(mode)
    const startedAt = Date.now()

    let syncSucceeded = false
    try {
      const result = mode === 'sync'
        ? await smartSync()
        : await fullSync()

      // Also when some files failed: every later sync tries those again by itself.
      if (mode === 'rebuild') setLastSyncTimestamp(Math.floor(startedAt / 1000))

      setLastSyncedAt(getLastSyncTimestamp())
      setLastSyncAttemptAt(Date.now())
      setLastSyncSummary({
        mode,
        finishedAt: Date.now(),
        result,
      })
      syncSucceeded = result.errors.length === 0
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Sync failed.'
      setLastSyncSummary({
        mode,
        finishedAt: Date.now(),
        error: message,
      })
      setLastSyncAttemptAt(Date.now())
      console.warn('Vault sync action failed', error) // the banner says it (App.tsx)
    } finally {
      dispatchGlobalSyncRefreshBlock({
        source: options?.source ?? 'topbar',
        requestedAt: Date.now(),
        vaultSyncAttempted: true,
        vaultSyncSucceeded: syncSucceeded,
      })
      setSyncActionRunning(null)
    }
  }, [needsVaultSetup, syncActionRunning])

  useEffect(() => {
    if (needsVaultSetup || !isBackgroundAuthority) return
    return startVaultLiveRefresh(() => getStoredVaultRoot(), {
      onSynced: () => {
        setLastSyncedAt(getLastSyncTimestamp())
        setLastSyncAttemptAt(Date.now())
        setLastSyncSummary(last => (last?.error ? null : last)) // it can be read again
      },
    })
  }, [needsVaultSetup, isBackgroundAuthority, turn])

  useEffect(() => {
    if (needsVaultSetup || !isBackgroundAuthority) return
    let isOver = false
    let stopReading = () => {}
    smartSync()
      .then((result) => {
        setLastSyncedAt(getLastSyncTimestamp())
        setLastSyncAttemptAt(Date.now())
        setLastSyncSummary({
          mode: 'sync',
          finishedAt: Date.now(),
          result,
        })
        finishMovedLinksOrch().catch(error => console.warn('A move is not finished; the next start tries again', error))
        if (!isOver) stopReading = startReadingNotesOnceOrch()
      })
      .catch((err) => {
        setLastSyncAttemptAt(Date.now())
        setLastSyncSummary({
          mode: 'sync',
          finishedAt: Date.now(),
          error: err instanceof Error ? err.message : 'Sync failed.',
        })
        console.warn('Failed to sync vault to IndexedDB cache', err) // the banner says it (App.tsx)
      })
    return () => {
      isOver = true
      stopReading()
    }
  }, [needsVaultSetup, isBackgroundAuthority, turn])

  return { syncActionRunning, lastSyncedAt, lastSyncAttemptAt, lastSyncSummary, runSyncAction, startSyncAgain }
}
