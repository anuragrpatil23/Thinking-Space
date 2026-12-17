// Tracks recent file writes made by this app, so that a listener on the vault
// watcher can tell them from changes made outside it.
//
// Ask with the same form of path the write was recorded under. The app records
// vault-relative paths (`notifyFileChanged`); the watcher reports absolute ones,
// and asking with those never matches. `vaultExternalChangeBlock` does that today.
//
// The index sync does not ask: a save that came back through the watcher is how
// most in-app saves get indexed (see `vaultLiveRefreshOrch`).
//
// Bounded ring buffer; entries expire after WINDOW_MS. Older entries get
// trimmed on access so we never pay GC cost on the write path.

const WINDOW_MS = 3000
const MAX_ENTRIES = 256

const recentWrites = new Map<string, number>()

function normalizePath(value: string): string {
  return value.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
}

function prune(now: number): void {
  if (recentWrites.size <= MAX_ENTRIES) {
    // Cheap pass: drop only expired entries when under the cap.
    for (const [path, ts] of recentWrites) {
      if (now - ts > WINDOW_MS) recentWrites.delete(path)
    }
    return
  }
  // Over cap: drop expired + oldest until back under.
  const entries = [...recentWrites.entries()].sort((a, b) => a[1] - b[1])
  for (const [path, ts] of entries) {
    if (recentWrites.size <= MAX_ENTRIES && now - ts <= WINDOW_MS) break
    recentWrites.delete(path)
  }
}

export function recordSelfWriteBlock(filePath: string): void {
  const normalized = normalizePath(filePath)
  if (!normalized) return
  const now = Date.now()
  recentWrites.set(normalized, now)
  prune(now)
}

export function wasRecentSelfWriteBlock(filePath: string, withinMs: number = WINDOW_MS): boolean {
  const normalized = normalizePath(filePath)
  if (!normalized) return false
  const ts = recentWrites.get(normalized)
  if (ts === undefined) return false
  const now = Date.now()
  if (now - ts > withinMs) {
    recentWrites.delete(normalized)
    return false
  }
  return true
}

/** Test-only: wipe the tracker. */
export function resetSelfWriteTrackerBlock(): void {
  recentWrites.clear()
}
