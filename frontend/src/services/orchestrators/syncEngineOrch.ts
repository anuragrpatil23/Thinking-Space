// The sync engine: brings many kinds of data up to date for many things (companies,
// cities, feeds), politely. For a tab that fetches on its own.
//
// A dataset says how to bring one kind of data up to date for one thing and
// nothing else: no loop, no pacing, no record of its own. The engine owns the
// rest, once:
//   - the plan: which (dataset, thing) items are due, read off the ledger
//     its owner keeps, in the vault (syncPlanBlock; the reads and writes are passed in);
//   - lanes: a dataset names the site it asks; items of one lane go one at a
//     time, paced, so a site is never asked twice at once. Lanes run side by
//     side, at most three;
//   - one item per thing at a time, so two datasets never write the same
//     thing's files together, and a dataset that needs another's result for
//     the same thing (options after prices) waits for it;
//   - failures: tried once more at the end of the run, then written to the
//     ledger and tried again by later checks (entryDueBlock). A site that is
//     limiting requests is given room, and after three such answers its lane
//     waits for the next check; a sign-in problem stops its lane at once;
//   - progress, the list of what just happened, and Stop.
// Nothing runs on a timer. Its owner asks for what is due when the app comes to
// the front (useAppFrontTriggerBlock); everything else is asked for by a person.

import {
  entryDueBlock,
  entryFailingBlock,
  syncKeyBlock,
  planBlock,
  recordFailureBlock,
  recordResultBlock,
  tallyBlock,
  type SyncAskBlock,
  type SyncCadenceBlock,
  type SyncThingBlock,
  type SyncDatasetPlanBlock,
  type SyncDayStartBlock,
  type SyncItemBlock,
  type SyncLedgerBlock,
  type SyncOutcomeBlock,
  type SyncResultBlock,
  type SyncScopeBlock,
  type SyncTallyBlock,
} from '@/services/lego_blocks/units/syncPlanBlock'

export interface SyncDatasetBlock<T extends SyncThingBlock<F>, F extends object = object> extends SyncDatasetPlanBlock<T> {
  label: string
  /** One line: what it keeps */
  about: string
  /** The site it asks. Items of one lane go one at a time. */
  lane: string
  /** The pause after an item that asked the site */
  paceMs?: number
  /** Datasets that must be through for the same thing first */
  needs?: string[]
  available(): boolean
  /** Bring one thing up to date (null for a job). Throw on failure. */
  /** `byHand`: someone asked for it just now (it may do what needs them, like a sign-in) */
  sync(thing: T | null, ctx: { root: string; signal: AbortSignal; byHand: boolean }): Promise<SyncResultBlock<F>>
  /** The dataset has nothing more waiting: write whatever it batched */
  flush?(root: string): Promise<void>
}

/** Thrown by a dataset when every item of its lane would fail the same way (not signed in). */
export class SyncLaneStopBlock extends Error {}

/**
 * Thrown by a dataset when the source answered but has nothing for this thing
 * (a fund has no analyst estimates, a foreign listing no SEC filings). Not a
 * failure: the item is recorded as not covered and asked again in a month.
 */
export class SyncNotCoveredBlock extends Error {}

/**
 * Thrown when the failure needs you (a sign-in that expired). The lane stops, and
 * the item is not tried again on its own: only once you ask, after signing in.
 */
export class SyncNeedsYouBlock extends Error {}

/** Everything sync covers; `yours` is the ids known to be in the person's lists. */
export type SyncRosterBlock<T extends SyncThingBlock> = (root: string, yours: Set<string>) => Promise<T[]>

export type SyncItemStateBlock = SyncOutcomeBlock | 'failed' | 'retrying' | 'postponed'

export interface SyncEventBlock {
  at: string
  dataset: string
  id: string
  state: SyncItemStateBlock
  detail?: string
  /** For one of the person's own things */
  yours: boolean
}

export interface SyncDatasetViewBlock {
  id: string
  label: string
  about: string
  cadence: SyncCadenceBlock
  available: boolean
  yours: SyncTallyBlock
  everyone: SyncTallyBlock
  /** Items of this dataset still waiting in the run */
  waiting: number
  /** Of those, the ones for the person's own things */
  waitingYours: number
  /** The thing being synced right now ('' for a job), or null */
  working: string | null
  failures: Array<{ id: string; error: string; at: string; yours: boolean }>
  /** Each of the person's things the dataset covers, A to Z, and where it stands: one mark each in the panel */
  cells: Array<{ id: string; state: SyncCellStateBlock }>
}

export type SyncCellStateBlock = 'fresh' | 'due' | 'failed' | 'working' | 'waiting' | 'never'

export interface SyncRunBlock {
  reason: 'auto' | 'user'
  startedAt: string
  total: number
  done: number
  failed: number
}

export interface SyncSnapshotBlock {
  /** The roster and ledgers have been read */
  ready: boolean
  /** Fetching is possible here (the desktop app) */
  canSync: boolean
  things: { yours: number; everyone: number }
  datasets: SyncDatasetViewBlock[]
  run: SyncRunBlock | null
  /** Things with something still to do in the run: yours, and everyone else */
  left: { yours: number; others: number }
  /** What each lane is on */
  working: Array<{ dataset: string; id: string }>
  /** What just happened, newest first */
  recent: SyncEventBlock[]
  /** Lanes that stopped early in the last run, and why */
  notices: string[]
}

export interface SyncEngineDepsBlock<T extends SyncThingBlock<F>, F extends object = object> {
  /** What the engine's work is called where background work is named ("F9 sync") */
  label: string
  /** When the current day began, for `daily` data: localDayStartBlock unless the data settles at an hour */
  dayStart: SyncDayStartBlock
  /** The things to keep up to date, `yours` being the ids known to be in the person's lists; setRoster replaces it */
  roster: SyncRosterBlock<T>
  now(): Date
  /** Resolves after `ms`; 0 still lets the app breathe between items */
  sleep(ms: number): Promise<void>
  root(): Promise<string | null>
  readLedger(root: string, dataset: string): Promise<SyncLedgerBlock>
  writeLedger(root: string, dataset: string, ledger: SyncLedgerBlock): Promise<void>
  readFacts(root: string): Promise<Record<string, F>>
  writeFacts(root: string, facts: Record<string, F>): Promise<void>
  readYours(root: string): Promise<string[]>
  writeYours(root: string, ids: string[]): Promise<void>
  /** Ids that count as the person's though no page has published them */
  tracked(root: string): Promise<string[]>
  /** Named while a run is on, so a main-thread stall is put down to it */
  activity?(label: string): { end(): void }
}

const MAX_LANES = 3
const AUTO_EVERY_MS = 10 * 60 * 1000
const LEDGER_WRITE_EVERY_MS = 20_000
const RECENT_KEPT = 120
const FAILURES_SHOWN = 40
const TRIES_PER_RUN = 2
const LIMIT_STRIKES = 3
const LIMIT_COOL_MS = 20_000
const LIMITED = /\b429\b|too many requests|rate.?limit|limiting requests/i

const EMPTY: SyncSnapshotBlock = { ready: false, canSync: false, things: { yours: 0, everyone: 0 }, datasets: [], run: null, left: { yours: 0, others: 0 }, working: [], recent: [], notices: [] }

const errorTextBlock = (err: unknown) =>
  (err instanceof Error ? err.message : String(err)).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')

type QueuedBlock = SyncItemBlock & { byHand: boolean; again: boolean }

export function createSyncEngineOrch<T extends SyncThingBlock<F>, F extends object = object>(deps: SyncEngineDepsBlock<T, F>) {
  const datasets = new Map<string, SyncDatasetBlock<T, F>>()
  let roster = deps.roster

  // -- What is known -----------------------------------------------------------
  let root: string | null = null
  let things: T[] = []
  let byId = new Map<string, T>()
  const ledgers: Record<string, SyncLedgerBlock> = {}
  const unsaved = new Set<string>()
  let facts: Record<string, F> = {}
  let factsUnsaved = false
  let lastLedgerWrite = 0
  let loading: Promise<void> | null = null
  let ready = false

  async function loadBlock(): Promise<void> {
    root = (await deps.root())?.replace(/\/+$/, '') || null
    if (!root) {
      things = []
      byId = new Map()
      ready = true
      return touch()
    }
    const at = root
    const [published, tracked, known] = await Promise.all([deps.readYours(at), deps.tracked(at), deps.readFacts(at)])
    if (!factsUnsaved) facts = known
    things = (await roster(at, new Set([...published, ...tracked]))).map(c => (facts[c.id] ? { ...c, facts: { ...facts[c.id], ...c.facts } } : c))
    byId = new Map(things.map(c => [c.id, c]))
    // A ledger with unsaved entries is newer than its file
    await Promise.all([...datasets.keys()].filter(id => !unsaved.has(id)).map(async (id) => { ledgers[id] = await deps.readLedger(at, id) }))
    ready = true
    touch()
  }
  const loadedBlock = () => (loading ??= loadBlock().catch(() => { loading = null }))
  /** Read the vault again (another device may have synced); never under a run. */
  const refreshBlock = () => (run ? loadedBlock() : (loading = loadBlock().catch(() => { loading = null })))

  async function writeLedgersBlock(): Promise<void> {
    if (!root) return
    lastLedgerWrite = deps.now().getTime()
    if (factsUnsaved) {
      factsUnsaved = false
      await deps.writeFacts(root, facts).catch(() => { factsUnsaved = true })
    }
    const ids = [...unsaved]
    unsaved.clear()
    await Promise.all(ids.map(id => deps.writeLedger(root!, id, ledgers[id] ?? {}).catch(() => { unsaved.add(id) })))
  }

  // -- The run -------------------------------------------------------------------
  let queue: QueuedBlock[] = []
  /** Keys waiting or being worked on */
  const pending = new Set<string>()
  /** Items left per dataset, to know when one has had its last */
  const left = new Map<string, number>()
  const working = new Map<string, QueuedBlock>()
  const busy = new Set<string>()
  const lanesOn = new Set<string>()
  const tries = new Map<string, number>()
  /** Items that failed or were put off in this run: what needs them is put off too */
  const unmet = new Set<string>()
  const parked = new Map<string, string>()
  const strikes = new Map<string, number>()
  let run: (SyncRunBlock & { everyone: boolean }) | null = null
  let recent: SyncEventBlock[] = []
  let stopping = false
  let abort = new AbortController()
  let activity: { end(): void } | null = null
  let lastAuto = 0
  const asks = new Set<{ keys: Set<string>; states: Record<string, SyncItemStateBlock>; done(states: Record<string, SyncItemStateBlock>): void }>()
  const savedListeners = new Set<(id: string, dataset: string) => void>()
  const drainedListeners = new Set<(run: { reason: 'auto' | 'user'; everyone: boolean; done: number; failed: number }) => void>()

  const sortQueueBlock = () => {
    const order = (i: QueuedBlock) => datasets.get(i.dataset)?.order ?? 99
    queue.sort((a, b) => Number(a.again) - Number(b.again) || Number(b.byHand) - Number(a.byHand)
      || Number(b.yours) - Number(a.yours) || order(a) - order(b) || a.id.localeCompare(b.id))
  }

  function logBlock(item: SyncItemBlock, state: SyncItemStateBlock, detail?: string): void {
    recent = [{ at: deps.now().toISOString(), dataset: item.dataset, id: item.id, state, yours: item.yours, ...(detail ? { detail } : {}) }, ...recent].slice(0, RECENT_KEPT)
  }

  /** An item is through, one way or another. */
  function finishBlock(item: SyncItemBlock, state: SyncItemStateBlock, detail?: string, quiet = false): void {
    pending.delete(item.key)
    left.set(item.dataset, (left.get(item.dataset) ?? 1) - 1)
    if (run) {
      run.done += 1
      if (state === 'failed') run.failed += 1
    }
    if (state === 'failed' || state === 'postponed') unmet.add(item.key)
    if (!quiet && state !== 'current') logBlock(item, state, detail)
    for (const ask of asks) {
      if (!ask.keys.delete(item.key)) continue
      ask.states[item.key] = state
      if (ask.keys.size === 0) {
        asks.delete(ask)
        ask.done(ask.states)
      }
    }
    touch()
  }

  function parkBlock(lane: string, why: string): void {
    parked.set(lane, why)
    const [gone, kept] = [queue.filter(i => datasets.get(i.dataset)?.lane === lane), queue.filter(i => datasets.get(i.dataset)?.lane !== lane)]
    queue = kept
    for (const item of gone) finishBlock(item, 'postponed', undefined, true)
  }

  /** The lane's next item that can start now; items whose need fell through are put off on the way. */
  function pickBlock(lane: string): QueuedBlock | null {
    for (let i = 0; i < queue.length; i += 1) {
      const item = queue[i]
      const dataset = datasets.get(item.dataset)
      if (!dataset || dataset.lane !== lane) continue
      if (item.id && busy.has(item.id)) continue
      const needs = (dataset.needs ?? []).map(n => syncKeyBlock(n, item.id))
      if (needs.some(k => unmet.has(k))) {
        queue.splice(i, 1)
        i -= 1
        finishBlock(item, 'postponed', undefined, true)
        continue
      }
      if (needs.some(k => pending.has(k))) continue
      queue.splice(i, 1)
      return item
    }
    return null
  }

  /** Works one item; returns how long the lane should rest before its next. */
  async function workBlock(item: QueuedBlock, lane: string): Promise<number> {
    const dataset = datasets.get(item.dataset)!
    const thing = item.id ? byId.get(item.id) ?? null : null
    let pause = 0
    if (item.id && !thing) {
      finishBlock(item, 'postponed', undefined, true)
    } else if (thing && !dataset.covers(thing)) {
      // Learned since the plan was made (a fund, a foreign listing): not this dataset's
      finishBlock(item, 'current', undefined, true)
    } else {
      working.set(lane, item)
      if (item.id) busy.add(item.id)
      touch()
      try {
        const result: SyncResultBlock<F> = await dataset.sync(thing, { root: root!, signal: abort.signal, byHand: item.byHand })
          .catch((err: unknown) => {
            // Nothing there for this thing: not a failure
            if (err instanceof SyncNotCoveredBlock) return { outcome: 'not-covered' as const, detail: errorTextBlock(err) }
            throw err
          })
        if (result.facts && thing) {
          facts = { ...facts, [thing.id]: { ...facts[thing.id], ...result.facts } }
          thing.facts = facts[thing.id]
          factsUnsaved = true
        }
        ledgers[dataset.id] = { ...ledgers[dataset.id], [item.id]: recordResultBlock(result, deps.now().toISOString(), dataset.version) }
        unsaved.add(dataset.id)
        strikes.delete(lane)
        if (result.outcome !== 'current') pause = dataset.paceMs ?? 0
        working.delete(lane)
        busy.delete(item.id)
        finishBlock(item, result.outcome, result.detail)
        if (result.outcome === 'fetched') for (const l of savedListeners) l(item.id, dataset.id)
      } catch (err) {
        const message = errorTextBlock(err)
        const needsYou = err instanceof SyncNeedsYouBlock
        const laneStop = needsYou || err instanceof SyncLaneStopBlock
        const tried = (tries.get(item.key) ?? 0) + 1
        tries.set(item.key, tried)
        working.delete(lane)
        busy.delete(item.id)
        pause = dataset.paceMs ?? 0
        if (!laneStop && !stopping && tried < TRIES_PER_RUN) {
          // Once more, after everything else
          queue.push({ ...item, again: true })
          logBlock(item, 'retrying', message)
          touch()
        } else {
          ledgers[dataset.id] = { ...ledgers[dataset.id], [item.id]: recordFailureBlock(ledgers[dataset.id]?.[item.id], message, deps.now().toISOString(), needsYou) }
          unsaved.add(dataset.id)
          finishBlock(item, 'failed', message)
        }
        if (laneStop) {
          parkBlock(lane, message)
        } else if (LIMITED.test(message)) {
          const n = (strikes.get(lane) ?? 0) + 1
          strikes.set(lane, n)
          if (n >= LIMIT_STRIKES) parkBlock(lane, `${dataset.label}: the site is limiting requests. The rest waits for the next check.`)
          else pause = LIMIT_COOL_MS * n
        }
      }
      // The dataset's last item of the run: let it write what it batched
      if (dataset.flush && (left.get(dataset.id) ?? 0) <= 0) await dataset.flush(root!).catch(() => undefined)
      if (unsaved.size > 0 && deps.now().getTime() - lastLedgerWrite > LEDGER_WRITE_EVERY_MS) await writeLedgersBlock()
    }
    return stopping ? 0 : pause
  }

  async function runLaneBlock(lane: string): Promise<void> {
    lanesOn.add(lane)
    let worked = false
    try {
      for (let item = pickBlock(lane); item; item = pickBlock(lane)) {
        worked = true
        const pause = await workBlock(item, lane)
        // Finishing may have freed a thing or a need another lane was waiting on
        kickBlock()
        await deps.sleep(pause)
      }
    } finally {
      lanesOn.delete(lane)
    }
    if (worked) kickBlock()
    else void settleBlock()
  }

  function kickBlock(): void {
    for (const item of queue) {
      if (lanesOn.size >= MAX_LANES) return
      const lane = datasets.get(item.dataset)?.lane
      if (lane && !lanesOn.has(lane) && !parked.has(lane)) void runLaneBlock(lane)
    }
    if (lanesOn.size === 0) void settleBlock()
  }

  let settling = false
  /** No lane is on: either the run is through, or what is left can never start. */
  async function settleBlock(): Promise<void> {
    if (settling || lanesOn.size > 0 || !run) return
    settling = true
    try {
      // Nothing can be waiting on anything now; anything left is stuck, and is put off rather than left hanging
      const stuck = queue
      queue = []
      for (const item of stuck) finishBlock(item, 'postponed', undefined, true)
      await writeLedgersBlock()
    } finally {
      settling = false
    }
    // Something was asked for while the ledgers were being written: the run goes on
    if (queue.length > 0 || lanesOn.size > 0) return kickBlock()
    const done = { reason: run.reason, everyone: run.everyone, done: run.done, failed: run.failed }
    run = null
    stopping = false
    tries.clear()
    unmet.clear()
    strikes.clear()
    pending.clear()
    left.clear()
    activity?.end()
    activity = null
    touch()
    for (const l of drainedListeners) l(done)
  }

  async function requestBlock(ask: SyncAskBlock, reason: 'auto' | 'user'): Promise<Record<string, SyncItemStateBlock>> {
    await loadedBlock()
    if (!root || stopping) return {}
    const items = planBlock([...datasets.values()].filter(d => d.available()), things, ledgers, ask, deps.now(), deps.dayStart)
    if (items.length === 0) return {}
    if (!run) {
      run = { reason, startedAt: deps.now().toISOString(), total: 0, done: 0, failed: 0, everyone: false }
      abort = new AbortController()
      parked.clear()
      activity = deps.activity?.(deps.label) ?? null
    }
    if (reason === 'user') {
      // Asked for by hand: a lane that stopped earlier gets another go
      run.reason = 'user'
      parked.clear()
      strikes.clear()
    }
    if (items.some(i => !i.yours)) run.everyone = true
    for (const item of items) {
      const queued = queue.find(q => q.key === item.key)
      if (queued) queued.byHand ||= reason === 'user'
      if (pending.has(item.key)) continue
      pending.add(item.key)
      left.set(item.dataset, (left.get(item.dataset) ?? 0) + 1)
      queue.push({ ...item, byHand: reason === 'user', again: false })
      run.total += 1
    }
    sortQueueBlock()
    const result = new Promise<Record<string, SyncItemStateBlock>>((done) => {
      asks.add({ keys: new Set(items.map(i => i.key)), states: {}, done })
    })
    touch()
    kickBlock()
    return result
  }

  // -- What the panel reads --------------------------------------------------------
  let snapshot = EMPTY
  let stale = true
  let timer: ReturnType<typeof setTimeout> | null = null
  const listeners = new Set<() => void>()

  function rebuildBlock(): void {
    stale = false
    const now = deps.now()
    const yours = things.filter(c => c.yours)
    const views = [...datasets.values()].sort((a, b) => a.order - b.order).map((d): SyncDatasetViewBlock => {
      const ledger = ledgers[d.id]
      const failures = Object.entries(ledger ?? {})
        .filter(([id, entry]) => entryFailingBlock(entry) && (d.job ? id === '' : Boolean(byId.get(id) && d.covers(byId.get(id)!))))
        .map(([id, entry]) => ({ id, error: entry.error ?? 'failed', at: entry.failedAt!, yours: byId.get(id)?.yours ?? false }))
        .sort((a, b) => Number(b.yours) - Number(a.yours) || a.id.localeCompare(b.id))
      const on = [...working.values()].find(i => i.dataset === d.id)
      const cells = d.job ? [] : yours.filter(c => !c.uncounted && d.covers(c)).map((c) => {
        const key = syncKeyBlock(d.id, c.id)
        const entry = ledger?.[c.id]
        const state: SyncCellStateBlock = on?.key === key ? 'working' : pending.has(key) ? 'waiting'
          : entryFailingBlock(entry) ? 'failed' : entryDueBlock(entry, d.cadence, now, deps.dayStart, d.version) ? 'due' : entry ? 'fresh' : 'never'
        return { id: c.id, state }
      }).sort((a, b) => a.id.localeCompare(b.id))
      return {
        id: d.id,
        label: d.label,
        about: d.about,
        cadence: d.cadence,
        available: d.available(),
        yours: d.job ? { total: 0, fresh: 0, due: 0, failed: 0, lastAt: null } : tallyBlock(d, yours, ledger, now, deps.dayStart),
        everyone: tallyBlock(d, things, ledger, now, deps.dayStart),
        waiting: queue.reduce((n, i) => n + Number(i.dataset === d.id), 0),
        waitingYours: queue.reduce((n, i) => n + Number(i.dataset === d.id && i.yours), 0),
        working: on ? on.id : null,
        failures: failures.slice(0, FAILURES_SHOWN),
        cells,
      }
    })
    const leftYours = new Set<string>()
    const leftOthers = new Set<string>()
    for (const item of [...queue, ...working.values()]) if (item.id) (item.yours ? leftYours : leftOthers).add(item.id)
    snapshot = {
      ready,
      canSync: views.some(v => v.available),
      things: { yours: yours.filter(c => !c.uncounted).length, everyone: things.filter(c => !c.uncounted).length },
      datasets: views,
      run: run ? { reason: run.reason, startedAt: run.startedAt, total: run.total, done: run.done, failed: run.failed } : null,
      left: { yours: leftYours.size, others: leftOthers.size },
      working: [...working.values()].map(i => ({ dataset: i.dataset, id: i.id })),
      recent,
      notices: [...parked.values()],
    }
  }

  /** Something changed. While a run is on, the panel is redrawn at most five times a second. */
  function touch(): void {
    stale = true
    if (listeners.size === 0 || timer) return
    timer = setTimeout(() => {
      timer = null
      rebuildBlock()
      for (const l of listeners) l()
    }, run ? 200 : 0)
  }

  return {
    registerDataset(dataset: SyncDatasetBlock<T, F>): void {
      datasets.set(dataset.id, dataset)
      loading = null
      touch()
    },
    setRoster(next: SyncRosterBlock<T>): void {
      roster = next
      loading = null
      touch()
    },
    read(): SyncSnapshotBlock {
      if (stale && !timer) rebuildBlock()
      return snapshot
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener)
      void loadedBlock()
      return () => { listeners.delete(listener) }
    },
    /** A thing's files changed (something new was saved). */
    onSaved(listener: (id: string, dataset: string) => void): () => void {
      savedListeners.add(listener)
      return () => { savedListeners.delete(listener) }
    },
    /** A run ended. */
    onDrained(listener: (run: { reason: 'auto' | 'user'; everyone: boolean; done: number; failed: number }) => void): () => void {
      drainedListeners.add(listener)
      return () => { drainedListeners.delete(listener) }
    },
    /** The automatic check: everything that is due, at most every ten minutes. */
    async syncDue(): Promise<void> {
      const now = deps.now().getTime()
      if (now - lastAuto < AUTO_EVERY_MS) return
      lastAuto = now
      await refreshBlock()
      void requestBlock({ scope: 'everyone', mode: 'due' }, 'auto')
    },
    /** By hand. Resolves when what was asked for is through, with each item's end state by key. */
    sync(ask: SyncAskBlock): Promise<Record<string, SyncItemStateBlock>> {
      return requestBlock(ask, 'user')
    },
    /** Asked for by the app, not a person (a page opening): it never does what needs you. */
    syncAuto(ask: SyncAskBlock): Promise<Record<string, SyncItemStateBlock>> {
      return requestBlock(ask, 'auto')
    },
    /** Sync now: what is due, what failed, and everything on demand. */
    syncNow(scope: SyncScopeBlock): Promise<Record<string, SyncItemStateBlock>> {
      return requestBlock({ scope, mode: 'now' }, 'user')
    },
    /** End the run after the items being worked on; what was waiting stays due. */
    stop(): void {
      if (!run) return
      stopping = true
      abort.abort()
      const left = queue
      queue = []
      for (const item of left) finishBlock(item, 'postponed', undefined, true)
      touch()
      if (lanesOn.size === 0) void settleBlock()
    },
    /** The things in the person's lists, as the page that shows them sees them; kept in the vault for every device. */
    async publishYours(ids: string[]): Promise<void> {
      await loadedBlock()
      if (!root || ids.length === 0) return
      const next = [...new Set(ids)].sort()
      const before = [...(await deps.readYours(root))].sort()
      if (before.join(',') === next.join(',')) return
      await deps.writeYours(root, next)
      await refreshBlock()
    },
  }
}

export type SyncEngineBlock<T extends SyncThingBlock<F>, F extends object = object> = ReturnType<typeof createSyncEngineOrch<T, F>>
