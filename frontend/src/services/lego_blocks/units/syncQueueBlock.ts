// A sync run's queue: what waits, what is being worked on, and how each item ended. It decides which item
// a lane may start next; working it is syncItemWorkBlock's, and the lanes are syncRunBlock's.

import { syncKeyBlock, type SyncItemBlock } from '@/services/lego_blocks/units/syncPlanBlock'
import type { SyncDatasetBlock, SyncEventBlock, SyncItemStateBlock, SyncQueuedBlock, SyncRunBlock } from '@/services/lego_blocks/units/syncEngineTypesBlock'

const RECENT_KEPT = 120

type SyncStatesBlock = Record<string, SyncItemStateBlock>
type SyncLaneOfBlock = Pick<SyncDatasetBlock<never>, 'lane' | 'order' | 'needs'>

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

export type SyncQueueBlock = ReturnType<typeof createSyncQueueBlock>

/** Those once more last, then what a person asked for, then the person's own things, then the datasets' order. */
const inTurnBlock = (datasets: ReadonlyMap<string, SyncLaneOfBlock>) => (a: SyncQueuedBlock, b: SyncQueuedBlock): number => {
  const order = (i: SyncQueuedBlock) => datasets.get(i.dataset)?.order ?? 99
  return Number(a.again) - Number(b.again) || Number(b.byHand) - Number(a.byHand)
    || Number(b.yours) - Number(a.yours) || order(a) - order(b) || a.id.localeCompare(b.id)
}

export function createSyncQueueBlock(datasets: ReadonlyMap<string, SyncLaneOfBlock>, now: () => Date, touch: () => void) {
  const state: SyncRunStateBlock = { run: null, queue: [], pending: new Set(), working: new Map(), recent: [], parked: new Map(), away: new Map() }
  const { pending, working, parked, away } = state
  /** Items left per dataset, to know when one has had its last */
  const left = new Map<string, number>()
  /** Things being worked on */
  const busy = new Set<string>()
  /** Items that failed or were put off in this run: what needs them is put off too */
  const unmet = new Set<string>()
  /** What a source was asked when it turned out to be away: last in its lane next time, or one bad address would keep the rest from ever being asked */
  const heldUp = new Set<string>()
  const asks = new Set<{ keys: Set<string>; states: SyncStatesBlock; done(states: SyncStatesBlock): void }>()

  const laneOf = (item: SyncItemBlock) => datasets.get(item.dataset)?.lane

  function log(item: SyncItemBlock, how: SyncItemStateBlock, detail?: string): void {
    state.recent = [{ at: now().toISOString(), dataset: item.dataset, id: item.id, state: how, yours: item.yours, ...(detail ? { detail } : {}) }, ...state.recent].slice(0, RECENT_KEPT)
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

  /** Put off everything that waits, or what waits in one lane. */
  function putOffWaiting(lane?: string): void {
    const goes = (i: SyncQueuedBlock) => lane === undefined || laneOf(i) === lane
    const gone = state.queue.filter(goes)
    state.queue = state.queue.filter(i => !goes(i))
    for (const item of gone) putOff(item)
  }

  return {
    state: state as Readonly<SyncRunStateBlock>,
    finish,
    putOff,
    putOffWaiting,
    /** Resolves when these are through, with each one's end state by key. */
    add(items: SyncItemBlock[], byHand: boolean): Promise<SyncStatesBlock> {
      const { queue } = state
      const run = state.run!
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
      queue.sort(inTurnBlock(datasets))
      return new Promise<SyncStatesBlock>((done) => { asks.add({ keys: new Set(items.map(i => i.key)), states: {}, done }) })
    },
    /** The lane's next item that can start now; items whose need fell through are put off on the way. */
    pick(lane: string): SyncQueuedBlock | null {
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
    },
    /** The lane is on this item; its thing is nobody else's until the answer is called. */
    take(lane: string, item: SyncQueuedBlock): () => void {
      working.set(lane, item)
      if (item.id) busy.add(item.id)
      touch()
      return () => {
        working.delete(lane)
        busy.delete(item.id)
      }
    },
    /** Once more, after everything else. */
    again(item: SyncQueuedBlock, why: string): void {
      state.queue.push({ ...item, again: true })
      log(item, 'retrying', why)
      touch()
    },
    /** Its source was out of reach, or not any more. */
    holdUp(key: string, isAway: boolean): void {
      if (isAway) heldUp.add(key)
      else heldUp.delete(key)
    },
    /** The lane takes nothing more in this run. */
    park(lane: string, why: string, reasons: 'parked' | 'away' = 'parked'): void {
      state[reasons].set(lane, why)
      putOffWaiting(lane)
    },
    /** Lanes that stopped get another go. */
    reopen(): void {
      parked.clear()
      away.clear()
    },
    waitsIn: (lane: string) => state.queue.some(i => laneOf(i) === lane),
    /** A person waits for something in this lane. */
    urgentIn: (lane: string) => state.queue.some(i => i.byHand && laneOf(i) === lane),
    /** Lanes with something waiting that have not stopped */
    openLanes: () => [...new Set(state.queue.map(laneOf))].filter((lane): lane is string => Boolean(lane) && !parked.has(lane!) && !away.has(lane!)),
    hadLast: (dataset: string) => (left.get(dataset) ?? 0) <= 0,
    begin(reason: 'auto' | 'user'): void {
      state.run = { reason, startedAt: now().toISOString(), total: 0, done: 0, failed: 0, everyone: false }
    },
    byHand(): void { state.run!.reason = 'user' },
    end(): void {
      state.run = null
      unmet.clear()
      pending.clear()
      left.clear()
    },
    /** Another vault: what just happened was in the last one. */
    forgetRecent(): void { state.recent = [] },
  }
}
