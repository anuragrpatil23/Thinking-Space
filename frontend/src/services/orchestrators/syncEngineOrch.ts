// The sync engine: brings many kinds of data up to date for many things (companies,
// cities, feeds), politely. For a tab that fetches on its own.
//
// A dataset says how to bring one kind of data up to date for one thing and
// nothing else: no loop, no pacing, no record of its own. The engine owns the
// rest, once:
//   - the plan: which (dataset, thing) items are due, read off the ledger
//     its owner keeps, in the vault (syncPlanBlock; the reads and writes are passed in);
//   - lanes: a dataset names the site it asks; items of one lane go one at a
//     time, paced. The turns are the app's (syncSiteGateBlock), so a site is never
//     asked twice at once even by two tabs, and a person's request goes first;
//   - one item per thing at a time, so two datasets never write the same
//     thing's files together, and a dataset that needs another's result for
//     the same thing (options after prices) waits for it;
//   - failures: tried once more at the end of the run, then written to the
//     ledger and tried again by later checks (entryDueBlock). A site that is
//     limiting requests is given room, and after three such answers its lane
//     waits for the next check; a sign-in problem stops its lane at once;
//   - what is not a failure: a source out of reach (SyncAwayError), Stop, and no
//     network leave the ledger as it was. A fetch that never ends is ended;
//   - its records: one that cannot be read is never taken for an empty one, and
//     saving adds to what another device wrote (syncStoreBlock);
//   - progress, the list of what just happened, and Stop.
// Nothing runs on a timer. Its owner asks for what is due when the app comes to
// the front (useAppFrontTriggerBlock); everything else is asked for by a person.
//
// Its parts: what it knows and saves (syncRecordsBlock), the run (syncRunBlock), what the panel reads
// (syncSnapshotBlock), and the words they share (syncEngineTypesBlock). Here: what to ask for, and when.

import { planBlock, type SyncAskBlock, type SyncDayStartBlock, type SyncScopeBlock, type SyncThingBlock } from '@/services/lego_blocks/units/syncPlanBlock'
import type { SyncDatasetBlock, SyncItemStateBlock, SyncRosterBlock, SyncSnapshotBlock } from '@/services/lego_blocks/units/syncEngineTypesBlock'
import { createSyncRecordsBlock, type SyncRecordsDepsBlock } from '@/services/lego_blocks/integrations/syncRecordsBlock'
import { createSyncRunBlock, type SyncRunDepsBlock, type SyncRunEndBlock } from '@/services/lego_blocks/integrations/syncRunBlock'
import { EMPTY_SYNC_SNAPSHOT_BLOCK, syncSnapshotBlock } from '@/services/lego_blocks/integrations/syncSnapshotBlock'

export * from '@/services/lego_blocks/units/syncEngineTypesBlock'
/** The names they had until 2026-12-23: the same classes. */
export { SyncSourceError } from '@/services/lego_blocks/units/syncEngineTypesBlock'
export { SyncNotCoveredError as SyncNotCoveredBlock, SyncNeedsYouError as SyncNeedsYouBlock, SyncAwayError as SyncAwayBlock } from '@/services/lego_blocks/units/syncEngineTypesBlock'

export interface SyncEngineDepsBlock<T extends SyncThingBlock<F>, F extends object = object> extends SyncRecordsDepsBlock<T, F>, SyncRunDepsBlock {
  /** When the current day began, for `daily` data: localDayStartBlock unless the data settles at an hour */
  dayStart: SyncDayStartBlock
  writeYours?(root: string, ids: string[]): Promise<void>
  /** The automatic check runs at most this often (ten minutes) */
  checkEveryMs?: number
  /** Whether there is a network at all; without one the automatic check waits */
  online?(): boolean
}

const AUTO_EVERY_MS = 10 * 60 * 1000

export function createSyncEngineOrch<T extends SyncThingBlock<F>, F extends object = object>(deps: SyncEngineDepsBlock<T, F>) {
  const datasets = new Map<string, SyncDatasetBlock<T, F>>()
  const savedListeners = new Set<(id: string, dataset: string) => void>()
  const drainedListeners = new Set<(run: SyncRunEndBlock) => void>()
  let lastAuto = 0
  /** The list of things changed while a run was on: read it again after */
  let wantsRefresh = false

  const records = createSyncRecordsBlock<T, F>(deps, { datasetIds: () => datasets.keys(), onMoved: () => run.forgetRecent(), touch })
  const { known } = records
  const run = createSyncRunBlock<T, F>(deps, datasets, records, {
    touch,
    onSaved(id, dataset) { for (const l of savedListeners) l(id, dataset) },
    onEnd(ended) {
      for (const l of drainedListeners) l(ended)
      if (!wantsRefresh) return
      wantsRefresh = false
      void takeInChanges()
    },
  })

  /** Read the vault again; never under a run. */
  const refresh = () => (run.state.run ? records.loaded() : records.reload())

  async function request(ask: SyncAskBlock, reason: 'auto' | 'user'): Promise<Record<string, SyncItemStateBlock>> {
    await records.loaded()
    if (!known.root || run.stopping()) return {}
    // A record that cannot be read says nothing about what is due. Running that one dataset by hand starts it again.
    if (reason === 'user' && ask.mode === 'force') {
      for (const id of (ask.datasets ?? []).filter(d => known.unreadable.has(d))) await records.startAgain(id)
      touch()
    }
    const items = planBlock([...datasets.values()].filter(d => d.available() && !known.unreadable.has(d.id)), known.things, known.ledgers, ask, deps.now(), deps.dayStart)
    return items.length > 0 ? run.add(items, reason) : {}
  }

  /**
   * The things to keep up to date are not what they were (one was added): take them in and fetch
   * what is due for the new ones. Only those: a tab says "changed" for every file it writes, a
   * fetch's own included, and what was just put off (a source out of reach, a Stop) must stay so.
   */
  async function takeInChanges(): Promise<void> {
    if (run.state.run) {
      wantsRefresh = true
      return
    }
    await records.loaded()
    const { root: before, byId: had } = known
    await refresh()
    const added = known.things.filter(t => known.root !== before || !had.has(t.id)).map(t => t.id)
    if (added.length > 0 && deps.online?.() !== false) void request({ scope: 'everyone', mode: 'due', ids: added }, 'auto')
  }

  // -- What the panel reads: worked out when it is asked for --------------------------
  let snapshot = EMPTY_SYNC_SNAPSHOT_BLOCK
  let stale = true
  let timer: ReturnType<typeof setTimeout> | null = null
  const listeners = new Set<() => void>()

  function rebuild(): void {
    stale = false
    snapshot = syncSnapshotBlock(datasets, known, run.state, deps.now(), deps.dayStart)
  }

  /** Something changed. While a run is on, the panel is redrawn at most five times a second. */
  function touch(): void {
    stale = true
    if (listeners.size === 0 || timer) return
    timer = setTimeout(() => {
      timer = null
      rebuild()
      for (const l of listeners) l()
    }, run.state.run ? 200 : 0)
  }

  return {
    registerDataset(dataset: SyncDatasetBlock<T, F>): void {
      datasets.set(dataset.id, dataset)
      records.forget()
      touch()
    },
    setRoster(next: SyncRosterBlock<T>): void {
      records.setRoster(next)
      records.forget()
      touch()
    },
    read(): SyncSnapshotBlock {
      if (stale && !timer) rebuild()
      return snapshot
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener)
      void records.loaded()
      return () => { listeners.delete(listener) }
    },
    /** A thing's files changed (something new was saved). */
    onSaved(listener: (id: string, dataset: string) => void): () => void {
      savedListeners.add(listener)
      return () => { savedListeners.delete(listener) }
    },
    /** A run ended. */
    onDrained(listener: (run: SyncRunEndBlock) => void): () => void {
      drainedListeners.add(listener)
      return () => { drainedListeners.delete(listener) }
    },
    /** The things changed (one was added, one removed). Under a run, taken in when it ends. */
    changed(): Promise<void> {
      return takeInChanges()
    },
    /** The automatic check: everything that is due, at most every ten minutes (`checkEveryMs`). */
    async syncDue(): Promise<void> {
      if (deps.online?.() === false) return
      const now = deps.now().getTime()
      if (now - lastAuto < (deps.checkEveryMs ?? AUTO_EVERY_MS)) return
      lastAuto = now
      await refresh()
      void request({ scope: 'everyone', mode: 'due' }, 'auto')
    },
    /** By hand. Resolves when what was asked for is through, with each item's end state by key. */
    sync(ask: SyncAskBlock): Promise<Record<string, SyncItemStateBlock>> {
      return request(ask, 'user')
    },
    /** Asked for by the app, not a person (a page opening): it never does what needs you. */
    syncAuto(ask: SyncAskBlock): Promise<Record<string, SyncItemStateBlock>> {
      return request(ask, 'auto')
    },
    /** Sync now: what is due, what failed, and everything on demand. */
    syncNow(scope: SyncScopeBlock): Promise<Record<string, SyncItemStateBlock>> {
      return request({ scope, mode: 'now' }, 'user')
    },
    /** End the run after the items being worked on; what was waiting stays due. */
    stop: run.stop,
    /** The things in the person's lists, as the page that shows them sees them; kept in the vault for every device. */
    async publishYours(ids: string[]): Promise<void> {
      await records.loaded()
      const { root } = known
      if (!root || ids.length === 0 || !deps.readYours || !deps.writeYours) return
      const next = [...new Set(ids)].sort()
      const saved = await deps.readYours(root).catch(() => null)
      if (!saved) return // unreadable just now: not a reason to write over it
      const before = [...saved].sort()
      if (before.join(',') === next.join(',')) return
      await deps.writeYours(root, next)
      await refresh()
    },
  }
}

export type SyncEngineBlock<T extends SyncThingBlock<F>, F extends object = object> = ReturnType<typeof createSyncEngineOrch<T, F>>
