// One gate per app for everything that fetches: a site is asked one thing at a time, whichever
// tab is asking, and at most a few sites are worked at once. Without it each sync engine keeps
// its own manners, and two tabs that read the same site would ask it together.
//
// Turns are taken one item at a time, so a long background run never holds up another tab: a
// person's own request goes first, then whoever has waited longest. After an answer the site
// rests for as long as the asker says; a resting site does not take up a place.

export interface SyncSiteGateBlock {
  /** Wait for a turn at `site`. False when `signal` ended the wait: nothing is held then. */
  enter(site: string, options?: { urgent?: () => boolean; signal?: AbortSignal }): Promise<boolean>
  /** Give the turn back. The site is asked nothing more for `restMs` (left out: free at once). */
  leave(site: string, restMs?: number): void
  /** The site said it is being asked too often. Returns how many times running, whoever was asking. */
  limited(site: string): number
  /** The site answered as it should, or a person wants it tried again. */
  answered(site: string): void
}

interface WaiterBlock { site: string; urgent: () => boolean; go: (granted: boolean) => void }

/**
 * A site's one name, so two tabs that write it differently share its turn: "https://www.Example.com/x"
 * and "example.com" are the same. A name that is not an address ("library") is used as it is.
 */
export function syncSiteNameBlock(site: string): string {
  return site.trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/[/?#:].*$/, '').replace(/^www\./, '')
}

export function createSyncSiteGateBlock({ sleep, most }: { sleep: (ms: number) => Promise<void>; most: number }): SyncSiteGateBlock {
  const working = new Set<string>()
  const resting = new Set<string>()
  const strikes = new Map<string, number>()
  let waiting: WaiterBlock[] = []

  function grant(): void {
    // Newly asked for by a person first; the order is otherwise the order of arrival
    for (const urgent of [true, false]) {
      for (const w of [...waiting]) {
        if (working.size >= most) return
        if (w.urgent() !== urgent || working.has(w.site) || resting.has(w.site)) continue
        waiting = waiting.filter(x => x !== w)
        working.add(w.site)
        w.go(true)
      }
    }
  }

  return {
    enter(rawSite, { urgent = () => false, signal } = {}) {
      const site = syncSiteNameBlock(rawSite)
      if (signal?.aborted) return Promise.resolve(false)
      return new Promise<boolean>((resolve) => {
        const onAbort = () => {
          waiting = waiting.filter(x => x !== waiter)
          resolve(false)
        }
        const waiter: WaiterBlock = {
          site,
          urgent,
          go: (granted) => {
            signal?.removeEventListener('abort', onAbort)
            resolve(granted)
          },
        }
        signal?.addEventListener('abort', onAbort, { once: true })
        waiting.push(waiter)
        grant()
      })
    },
    leave(rawSite, restMs) {
      const site = syncSiteNameBlock(rawSite)
      working.delete(site)
      if (restMs !== undefined) {
        resting.add(site)
        void sleep(restMs).then(() => {
          resting.delete(site)
          grant()
        })
      }
      grant()
    },
    limited(rawSite) {
      const site = syncSiteNameBlock(rawSite)
      const n = (strikes.get(site) ?? 0) + 1
      strikes.set(site, n)
      return n
    },
    answered(rawSite) {
      strikes.delete(syncSiteNameBlock(rawSite))
    },
  }
}

/** The app's gate: every engine uses this one unless a test gives it another. */
export const appSyncSiteGateBlock: SyncSiteGateBlock = createSyncSiteGateBlock({
  sleep: ms => new Promise(resolve => setTimeout(resolve, ms)),
  most: 3,
})
