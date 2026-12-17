import { useCallback, useEffect, useState } from 'react'
import type { SyncResult } from '@/services/lego_blocks/integrations/vaultNoteIndexerBlock'
import { dispatchGlobalSyncRefreshBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import { startVaultLiveRefresh } from '@/services/orchestrators/vaultLiveRefreshOrch'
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
  const [syncActionRunning, setSyncActionRunning] = useState<'sync' | 'rebuild' | null>(null)
  const [lastSyncedAt, setLastSyncedAt] = useState(() => getLastSyncTimestamp())
  const [lastSyncAttemptAt, setLastSyncAttemptAt] = useState<number | null>(null)
  const [lastSyncSummary, setLastSyncSummary] = useState<SyncRunSummary | null>(null)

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

      if (mode === 'rebuild') {
        if (result.errors.length === 0) {
          setLastSyncTimestamp(Math.floor(startedAt / 1000))
        } else {
          setLastSyncTimestamp(0)
        }
      }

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
      console.error('Vault sync action failed', error)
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
      },
    })
  }, [needsVaultSetup, isBackgroundAuthority])

  useEffect(() => {
    if (needsVaultSetup || !isBackgroundAuthority) return
    smartSync()
      .then((result) => {
        setLastSyncedAt(getLastSyncTimestamp())
        setLastSyncAttemptAt(Date.now())
        setLastSyncSummary({
          mode: 'sync',
          finishedAt: Date.now(),
          result,
        })
      })
      .catch((err) => {
        setLastSyncAttemptAt(Date.now())
        setLastSyncSummary({
          mode: 'sync',
          finishedAt: Date.now(),
          error: err instanceof Error ? err.message : 'Sync failed.',
        })
        console.error('Failed to sync vault to IndexedDB cache', err)
      })
  }, [needsVaultSetup, isBackgroundAuthority])

  return { syncActionRunning, lastSyncedAt, lastSyncAttemptAt, lastSyncSummary, runSyncAction }
}
