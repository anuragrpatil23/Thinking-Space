// A sync engine's run: works what it is given, one item at a time for each site and for each thing, and
// ends when nothing is left. What to ask for is the engine's (syncEngineOrch); how an item ended goes
// into the records (syncRecordsBlock); the turns at a site are the app's (syncSiteGateBlock).

import {
  recordFailureBlock,
  recordResultBlock,
  syncKeyBlock,
  type SyncItemBlock,
  type SyncResultBlock,
  type SyncThingBlock,
} from '@/services/lego_blocks/units/syncPlanBlock'
import {
  SyncAwayError,
  SyncLaneStopBlock,
  SyncNeedsYouError,
  SyncNotCoveredError,
  syncErrorTextBlock,
  type SyncDatasetBlock,
  type SyncEventBlock,
  type SyncItemStateBlock,
  type SyncQueuedBlock,
  type SyncRunBlock,
} from '@/services/lego_blocks/units/syncEngineTypesBlock'
import { endedWorkBlock } from '@/services/lego_blocks/units/endedWorkBlock'
import { appSyncSiteGateBlock, type SyncSiteGateBlock } from '@/services/lego_blocks/units/syncSiteGateBlock'
import type { SyncRecordsBlock } from '@/services/lego_blocks/integrations/syncRecordsBlock'

const RECENT_KEPT = 120
const TRIES_PER_RUN = 2
const LIMIT_STRIKES = 3
const LIMIT_COOL_MS = 20_000
const ITEM_LIMIT_MS = 30 * 60 * 1000
const LIMITED = /\b429\b|too many requests|rate.?limit|limiting requests/i

export interface SyncRunDepsBlock {
  /** What the engine's work is called where background work is named ("F9 sync") */
  label: string
  now(): Date
  /** The app's turns at each site, unless a test brings its own */
  gate?: SyncSiteGateBlock
  /** Named while a run is on, so a main-thread stall is put down to it */
  activity?(label: string): { end(): void }
}

export interface SyncRunStateBlock {
  /** The run that is on; `everyone`: it has items for more than the person's own things */
  run: (SyncRunBlock & { everyone: boolean }) | null
  queue: SyncQueuedBlock[]
  /** Keys waiting or being worked on */
  pending: Set<string>
  /** What each lane is on */
  working: Map<string, SyncQueuedBlock>
  /** What just happened, newest first; it outlives the run */
  recent: SyncEventBlock[]
  /** Lanes that stopped early, and why; kept until the next run */
  parked: Map<string, string>
  /** Lanes whose source is out of reach, and why; kept until the next run */
  away: Map<string, string>
}

export interface SyncRunEndBlock { reason: 'auto' | 'user'; everyone: boolean; done: number; failed: number }

/** `touch`: something changed. `onSaved`: a thing's files changed. `onEnd`: the run is through and its records are written. */
export function createSyncRunBlock<T extends SyncThingBlock<F>, F extends object = object>(
  deps: SyncRunDepsBlock, datasets: ReadonlyMap<string, SyncDatasetBlock<T, F>>, records: SyncRecordsBlock<T, F>,
  { touch, onSaved, onEnd }: { touch(): void; onSaved(id: string, dataset: string): void; onEnd(run: SyncRunEndBlock): void },
) {
  const gate = deps.gate ?? appSyncSiteGateBlock
  const { known } = records
  const state: SyncRunStateBlock = { run: null, queue: [], pending: new Set(), working: new Map(), recent: [], parked: new Map(), away: new Map() }
  const { pending, working, parked, away } = state
  /** Items left per dataset, to know when one has had its last */
  const left = new Map<string, number>()
  /** Things being worked on */
  const busy = new Set<string>()
  const lanesOn = new Set<string>()
  const tries = new Map<string, number>()
  /** Items that failed or were put off in this run: what needs them is put off too */
  const unmet = new Set<string>()
  /** What a source was asked when it turned out to be away: last in its lane next time, or one bad address would keep the rest from ever being asked */
  const heldUp = new Set<string>()
  const asks = new Set<{ keys: Set<string>; states: Record<string, SyncItemStateBlock>; done(states: Record<string, SyncItemStateBlock>): void }>()
  let stopping = false
  let settling = false
  let abort = new AbortController()
  let activity: { end(): void } | null = null

  const laneOf = (item: SyncItemBlock) => datasets.get(item.dataset)?.lane

  function sortQueue(): void {
    const order = (i: SyncQueuedBlock) => datasets.get(i.dataset)?.order ?? 99
    state.queue.sort((a, b) => Number(a.again) - Number(b.again) || Number(b.byHand) - Number(a.byHand)
      || Number(b.yours) - Number(a.yours) || order(a) - order(b) || a.id.localeCompare(b.id))
  }

  function log(item: SyncItemBlock, how: SyncItemStateBlock, detail?: string): void {
    state.recent = [{ at: deps.now().toISOString(), dataset: item.dataset, id: item.id, state: how, yours: item.yours, ...(detail ? { detail } : {}) }, ...state.recent].slice(0, RECENT_KEPT)
  }

  /** An item is through, one way or another. */
  function finish(item: SyncItemBlock, how: SyncItemStateBlock, detail?: string, quiet = false): void {
    pending.delete(item.key)
    left.set(item.dataset, (left.get(item.dataset) ?? 1) - 1)
    if (state.run) {
      state.run.done += 1
      if (how === 'failed') state.run.failed += 1
    }
    if (how === 'failed' || how === 'postponed') unmet.add(item.key)
    if (!quiet && how !== 'current') log(item, how, detail)
    for (const ask of asks) {
      if (!ask.keys.delete(item.key)) continue
      ask.states[item.key] = how
      if (ask.keys.size === 0) {
        asks.delete(ask)
        ask.done(ask.states)
      }
    }
    touch()
  }

  /** Not now, and nothing is written down: it stays due. */
  const putOff = (item: SyncItemBlock) => finish(item, 'postponed', undefined, true)

  function putOffQueue(): void {
    const waiting = state.queue
    state.queue = []
    for (const item of waiting) putOff(item)
  }

  /** The lane takes nothing more in this run. */
  function park(lane: string, why: string, reasons = parked): void {
    reasons.set(lane, why)
    const gone = state.queue.filter(i => laneOf(i) === lane)
    state.queue = state.queue.filter(i => laneOf(i) !== lane)
    for (const item of gone) putOff(item)
  }

  /** The lane's next item that can start now; items whose need fell through are put off on the way. */
  function pick(lane: string): SyncQueuedBlock | null {
    const { queue } = state
    for (let i = 0; i < queue.length; i += 1) {
      const item = queue[i]
      const dataset = datasets.get(item.dataset)
      if (!dataset || dataset.lane !== lane) continue
      if (item.id && busy.has(item.id)) continue
      const needs = (dataset.needs ?? []).map(n => syncKeyBlock(n, item.id))
      if (needs.some(k => unmet.has(k))) {
        queue.splice(i, 1)
        i -= 1
        putOff(item)
        continue
      }
      if (needs.some(k => pending.has(k))) continue
      queue.splice(i, 1)
      return item
    }
    return null
  }

  const fetchItem = (item: SyncQueuedBlock, dataset: SyncDatasetBlock<T, F>, thing: T | null): Promise<SyncResultBlock<F>> =>
    endedWorkBlock(signal => dataset.sync(thing, { root: known.root!, signal, byHand: item.byHand }), abort.signal, dataset.limitMs ?? ITEM_LIMIT_MS)
      .catch((err: unknown) => {
        // Nothing there for this thing: not a failure
        if (err instanceof SyncNotCoveredError) return { outcome: 'not-covered' as const, detail: syncErrorTextBlock(err) }
        throw err
      })

  /** The item did not come through: once more, written down, or left due. Returns how long the lane should rest. */
  function failed(item: SyncQueuedBlock, dataset: SyncDatasetBlock<T, F>, err: unknown): number {
    const { lane } = dataset
    const message = syncErrorTextBlock(err)
    const isAway = err instanceof SyncAwayError
    const needsYou = err instanceof SyncNeedsYouError
    const laneStop = needsYou || err instanceof SyncLaneStopBlock
    const tried = (tries.get(item.key) ?? 0) + 1
    tries.set(item.key, tried)
    if (isAway || (stopping && abort.signal.aborted)) {
      // Out of reach, or stopped by hand: nothing was learned, so nothing is written down
      putOff(item)
    } else if (!laneStop && tried < TRIES_PER_RUN) {
      // Once more, after everything else
      state.queue.push({ ...item, again: true })
      log(item, 'retrying', message)
      touch()
    } else {
      records.write(dataset.id, item.id, recordFailureBlock(known.ledgers[dataset.id]?.[item.id], message, deps.now().toISOString(), needsYou))
      finish(item, 'failed', message)
    }
    if (isAway) {
      heldUp.add(item.key)
      park(lane, message, away)
    } else if (laneStop) {
      park(lane, message)
    } else if (LIMITED.test(message)) {
      const n = gate.limited(lane)
      if (n < LIMIT_STRIKES) return LIMIT_COOL_MS * n
      park(lane, `${dataset.label}: the site is limiting requests. The rest waits for the next check.`)
    }
    return dataset.paceMs ?? 0
  }

  /** Let a dataset write what it batched. Only then do its items count as fetched in the vault; when it fails they are asked again. */
  async function flush(dataset: SyncDatasetBlock<T, F>): Promise<void> {
    const batch = records.batch(dataset.id)
    try {
      await dataset.flush?.(known.root!)
      batch.written()
    } catch (err) {
      batch.lost()
      park(dataset.lane, `${dataset.label}: what was fetched could not be saved. ${syncErrorTextBlock(err)}`)
    }
  }

  /** Works one item; returns how long the lane should rest before its next. */
  async function work(item: SyncQueuedBlock, lane: string): Promise<number> {
    const dataset = datasets.get(item.dataset)!
    const thing = item.id ? known.byId.get(item.id) ?? null : null
    if (item.id && !thing) {
      putOff(item)
      return 0
    }
    if (thing && !dataset.covers(thing)) {
      // Learned since the plan was made (a fund, a foreign listing): not this dataset's
      finish(item, 'current', undefined, true)
      return 0
    }
    let pause = 0
    const release = () => {
      working.delete(lane)
      busy.delete(item.id)
    }
    working.set(lane, item)
    if (item.id) busy.add(item.id)
    touch()
    try {
      const result = await fetchItem(item, dataset, thing)
      if (result.facts && thing) records.learn(thing, result.facts)
      records.write(dataset.id, item.id, recordResultBlock(result, deps.now().toISOString(), dataset.version), Boolean(dataset.flush))
      heldUp.delete(item.key)
      gate.answered(lane)
      if (result.outcome !== 'current') pause = dataset.paceMs ?? 0
      release()
      finish(item, result.outcome, result.detail)
      if (result.outcome === 'fetched') onSaved(item.id, dataset.id)
    } catch (err) {
      release()
      pause = failed(item, dataset, err)
    }
    // The dataset's last item of the run, or a while since it wrote
    if (dataset.flush && ((left.get(dataset.id) ?? 0) <= 0 || records.batchDue(dataset.id))) await flush(dataset)
    if (records.saveDue()) await records.save()
    return stopping ? 0 : pause
  }

  async function runLane(lane: string): Promise<void> {
    lanesOn.add(lane)
    const { signal } = abort
    const waits = () => state.queue.some(i => laneOf(i) === lane)
    const urgent = () => state.queue.some(i => i.byHand && laneOf(i) === lane)
    let worked = false
    try {
      while (waits() && await gate.enter(lane, { urgent, signal })) {
        const item = pick(lane)
        if (!item) {
          gate.leave(lane)
          break
        }
        worked = true
        let pause = 0
        try {
          pause = await work(item, lane)
        } finally {
          gate.leave(lane, pause)
        }
        // Finishing may have freed a thing or a need another lane was waiting on
        kick()
      }
    } finally {
      lanesOn.delete(lane)
    }
    if (worked) kick()
    else void settle()
  }

  /** Every lane with something waiting is on. */
  function kick(): void {
    for (const lane of new Set(state.queue.map(laneOf))) {
      if (lane && !lanesOn.has(lane) && !parked.has(lane) && !away.has(lane)) void runLane(lane)
    }
    if (lanesOn.size === 0) void settle()
  }

  /** No lane is on: either the run is through, or what is left can never start. */
  async function settle(): Promise<void> {
    if (settling || lanesOn.size > 0 || !state.run) return
    settling = true
    try {
      // Nothing can be waiting on anything now; anything left is stuck, and is put off rather than left hanging
      putOffQueue()
      // A batch whose last items were put off (Stop, a lane that stopped) has not been written yet
      for (const dataset of datasets.values()) if (records.hasBatch(dataset.id)) await flush(dataset)
      await records.save()
    } finally {
      settling = false
    }
    // Something was asked for while the ledgers were being written: the run goes on
    if (state.queue.length > 0 || lanesOn.size > 0) return kick()
    const { reason, everyone, done, failed: failures } = state.run
    state.run = null
    stopping = false
    tries.clear()
    unmet.clear()
    pending.clear()
    left.clear()
    activity?.end()
    activity = null
    touch()
    onEnd({ reason, everyone, done, failed: failures })
  }

  /** Stopped lanes get another go. */
  function reopen(): void {
    parked.clear()
    away.clear()
  }

  return {
    state: state as Readonly<SyncRunStateBlock>,
    /** Stop was asked for, and the items in hand are not through: nothing new is taken in. */
    stopping: () => stopping,
    /** Take these in, starting a run when none is on. Resolves when they are through, with each one's end state by key. */
    add(items: SyncItemBlock[], reason: 'auto' | 'user'): Promise<Record<string, SyncItemStateBlock>> {
      const byHand = reason === 'user'
      if (!state.run) {
        state.run = { reason, startedAt: deps.now().toISOString(), total: 0, done: 0, failed: 0, everyone: false }
        abort = new AbortController()
        reopen()
        activity = deps.activity?.(deps.label) ?? null
      }
      const { run, queue } = state
      if (byHand) {
        run.reason = 'user'
        for (const lane of parked.keys()) gate.answered(lane)
        reopen()
      }
      if (items.some(i => !i.yours)) run.everyone = true
      for (const item of items) {
        const queued = queue.find(q => q.key === item.key)
        if (queued) queued.byHand ||= byHand
        if (pending.has(item.key)) continue
        pending.add(item.key)
        left.set(item.dataset, (left.get(item.dataset) ?? 0) + 1)
        queue.push({ ...item, byHand, again: heldUp.has(item.key) })
        run.total += 1
      }
      sortQueue()
      const through = new Promise<Record<string, SyncItemStateBlock>>((done) => {
        asks.add({ keys: new Set(items.map(i => i.key)), states: {}, done })
      })
      touch()
      kick()
      return through
    },
    /** End the run after the items being worked on; what was waiting stays due. */
    stop(): void {
      if (!state.run) return
      stopping = true
      abort.abort()
      putOffQueue()
      touch()
      if (lanesOn.size === 0) void settle()
    },
    /** Another vault: what just happened was in the last one. */
    forgetRecent(): void { state.recent = [] },
  }
}
