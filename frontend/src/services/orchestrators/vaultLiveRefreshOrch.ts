/**
 * Vault live refresh — keeps the IndexedDB cache in sync with external file
 * changes without requiring a manual refresh.
 *
 * Two signals feed one queue, worked through one item at a time:
 *  1. Window focus / document visibility — universal, fires when the user
 *     returns to Thinking Space after editing files elsewhere. Syncs the whole
 *     vault: it is the net under #2, which can miss what iCloud brings in.
 *  2. Electron filesystem watcher (chokidar in the main process) — emits
 *     IPC events while the app is open, for true live updates. Updates only the
 *     files it named; the whole vault only when `syncChangedPaths` asks for it.
 *
 * Non-Electron platforms rely solely on #1.
 *
 * The app's own writes come back through the watcher too, and are let through on
 * purpose: most saves do not update the cache themselves, so this is what indexes
 * them. It cannot feed itself: `.thinking-space/` is not watched, and a note
 * whose links were healed is not healed twice.
 */

import { tellFailureBlock } from '@/services/lego_blocks/units/debugLogBlock'
import { syncChangedPaths, type VaultPathChange } from './vaultChangedPathsSyncOrch'
import { smartSync } from './vaultSyncOrch'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { toVaultRelative } from '@/services/lego_blocks/integrations/vaultExternalChangeBlock'
import { setManagedVaultGitignorePrefixes } from '@/services/lego_blocks/integrations/vaultGitignoreBlock'
import { getStoredSyncExcludedPathPrefixes } from '@/services/lego_blocks/units/vaultSyncExclusionsBlock'

type Trigger = 'focus' | 'visibility' | 'fs'

interface RefreshOptions {
  /** Minimum gap (ms) between focus-driven syncs. */
  focusThrottleMs?: number
  /** Debounce (ms) for collapsing fs-event bursts. */
  fsDebounceMs?: number
  /** Called after each whole-vault sync that ran, not after an update of a few files. */
  onSynced?: (trigger: Trigger) => void
}

export function startVaultLiveRefresh(
  getVaultRoot: () => string | null,
  options: RefreshOptions = {},
): () => void {
  const focusThrottleMs = options.focusThrottleMs ?? 5000
  const fsDebounceMs = options.fsDebounceMs ?? 800
  let lastFocusRunAt = 0
  let fsTimer: number | null = null
  let disposed = false

  // What is waiting. Nothing is dropped because a sync is running: the running
  // one has already listed the vault, so it would not see the change.
  const changedPaths = new Map<string, VaultPathChange>()
  /** A reported path that is not under the vault root as this window knows it. */
  let unplacedPath: string | null = null
  let burstEnded = false
  let vaultSyncWanted: { trigger: Trigger; detail?: string } | null = null
  let working = false

  const syncVault = async (trigger: Trigger, detail?: string) => {
    // One line per sync, naming what asked for it. A sync is a full vault walk
    // plus index writes, and "something is syncing every 12s all night" was
    // undiagnosable without this (2026-10-03).
    console.info(`[vaultLiveRefresh] sync trigger=${trigger}${detail ? ` ${detail}` : ''}`)
    try {
      await smartSync()
      options.onSynced?.(trigger)
    } catch (err) {
      tellFailureBlock('Your folder could not be read again. Lists may be out of date; use Sync to try again.', err, 'Sync')
    }
  }

  const updateChangedPaths = async () => {
    const changes = [...changedPaths.values()]
    if (changes.length === 0) return
    changedPaths.clear()
    const last = changes[changes.length - 1]
    const detail = `${last.kind} ${last.path}${changes.length > 1 ? ` (+${changes.length - 1})` : ''}`
    try {
      const outcome = await syncChangedPaths(changes)
      if (outcome.status === 'needs-vault-sync') {
        vaultSyncWanted ??= { trigger: 'fs', detail: `${detail}: ${outcome.reason}` }
      } else if (outcome.changedSomething) {
        console.info(`[vaultLiveRefresh] updated ${detail}`)
      }
    } catch (err) {
      console.warn('[vaultLiveRefresh] update failed, syncing the vault instead', err)
      vaultSyncWanted ??= { trigger: 'fs', detail }
    }
  }

  const work = async () => {
    if (working) return
    working = true
    while (!disposed && (burstEnded || vaultSyncWanted)) {
      if (burstEnded) {
        burstEnded = false
        await updateChangedPaths()
      } else if (vaultSyncWanted) {
        const { trigger, detail } = vaultSyncWanted
        vaultSyncWanted = null
        await syncVault(trigger, detail)
      }
    }
    working = false
  }

  const wantVaultSync = (trigger: Trigger, detail?: string) => {
    vaultSyncWanted ??= { trigger, detail }
    void work()
  }

  const onFocusOrVisible = (trigger: Trigger) => {
    if (disposed) return
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
    const now = Date.now()
    if (now - lastFocusRunAt < focusThrottleMs) return
    lastFocusRunAt = now
    wantVaultSync(trigger)
  }

  const onWindowFocus = () => onFocusOrVisible('focus')
  const onVisibilityChange = () => onFocusOrVisible('visibility')

  window.addEventListener('focus', onWindowFocus)
  document.addEventListener('visibilitychange', onVisibilityChange)

  let unsubscribeFsWatch: (() => void) | null = null
  /** The one that is watched: by the time it ends the folder may have another place. */
  let watchedRoot: string | null = null
  if (isElectron() && window.electronAPI?.vaultWatchStart && window.electronAPI?.onVaultWatchEvent) {
    const root = getVaultRoot()
    if (root) {
      watchedRoot = root
      window.electronAPI.vaultWatchStart(root).catch((err) =>
        console.warn('[vaultLiveRefresh] failed to start fs watch', err),
      )
      // Ensure the vault .gitignore has the app-managed baseline (`ai-raw/`,
      // `ai-activity/`, …) plus any dynamic prefixes contributed by extensions
      // like price ticks. Fire-and-forget: this is best-effort — a missing entry
      // in .gitignore doesn't stop the app, and any writer error is already
      // swallowed inside setManagedVaultGitignorePrefixes.
      void setManagedVaultGitignorePrefixes(getStoredSyncExcludedPathPrefixes()).catch(() => undefined)
      unsubscribeFsWatch = window.electronAPI.onVaultWatchEvent((event) => {
        const path = toVaultRelative(event.path, root)
        if (path === null) {
          unplacedPath = event.path
        } else if (path === '') {
          vaultSyncWanted ??= { trigger: 'fs', detail: 'more changed at once than could be told' }
        } else {
          changedPaths.delete(path)
          changedPaths.set(path, { kind: event.kind, path })
        }
        if (fsTimer !== null) window.clearTimeout(fsTimer)
        fsTimer = window.setTimeout(() => {
          fsTimer = null
          burstEnded = true
          if (unplacedPath !== null) vaultSyncWanted ??= { trigger: 'fs', detail: `outside ${root}: ${unplacedPath}` }
          unplacedPath = null
          void work()
        }, fsDebounceMs)
      })
    }
  }

  return () => {
    disposed = true
    window.removeEventListener('focus', onWindowFocus)
    document.removeEventListener('visibilitychange', onVisibilityChange)
    if (fsTimer !== null) {
      window.clearTimeout(fsTimer)
      fsTimer = null
    }
    if (unsubscribeFsWatch) unsubscribeFsWatch()
    if (watchedRoot) window.electronAPI?.vaultWatchStop?.(watchedRoot).catch(() => { /* noop */ })
  }
}
