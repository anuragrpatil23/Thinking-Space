// A sync engine's run: works what it is given, one item at a time for each site and for each thing, and
// ends when nothing is left. What to ask for is the engine's (syncEngineOrch); what waits is
// syncQueueBlock's, working an item syncItemWorkBlock's; the turns at a site are the app's (syncSiteGateBlock).

import type { SyncItemBlock, SyncThingBlock } from '@/services/lego_blocks/units/syncPlanBlock'
import type { SyncDatasetBlock, SyncItemStateBlock } from '@/services/lego_blocks/units/syncEngineTypesBlock'
import { createSyncQueueBlock } from '@/services/lego_blocks/units/syncQueueBlock'
import { appSyncSiteGateBlock, type SyncSiteGateBlock } from '@/services/lego_blocks/units/syncSiteGateBlock'
import { createSyncItemWorkBlock } from '@/services/lego_blocks/integrations/syncItemWorkBlock'
import type { SyncRecordsBlock } from '@/services/lego_blocks/integrations/syncRecordsBlock'

export interface SyncRunDepsBlock {
  /** What the engine's work is called where background work is named ("F9 sync") */
  label: string
  now(): Date
  /** The app's turns at each site, unless a test brings its own */
  gate?: SyncSiteGateBlock
  /** Named while a run is on, so a main-thread stall is put down to it */
  activity?(label: string): { end(): void }
}

export interface SyncRunEndBlock { reason: 'auto' | 'user'; everyone: boolean; done: number; failed: number }

/** `touch`: something changed. `onSaved`: a thing's files changed. `onEnd`: the run is through and its records are written. */
export function createSyncRunBlock<T extends SyncThingBlock<F>, F extends object = object>(
  deps: SyncRunDepsBlock, datasets: ReadonlyMap<string, SyncDatasetBlock<T, F>>, records: SyncRecordsBlock<T, F>,
  { touch, onSaved, onEnd }: { touch(): void; onSaved(id: string, dataset: string): void; onEnd(run: SyncRunEndBlock): void },
) {
  const gate = deps.gate ?? appSyncSiteGateBlock
  const queue = createSyncQueueBlock(datasets, deps.now, touch)
  const { state } = queue
  const items = createSyncItemWorkBlock<T, F>({ datasets, records, queue, gate, now: deps.now, onSaved })
  const lanesOn = new Set<string>()
  let stopping = false
  let settling = false
  let abort = new AbortController()
  let activity: { end(): void } | null = null

  async function runLane(lane: string): Promise<void> {
    lanesOn.add(lane)
    const { signal } = abort
    const urgent = () => queue.urgentIn(lane)
    let worked = false
    try {
      while (queue.waitsIn(lane) && await gate.enter(lane, { urgent, signal })) {
        const item = queue.pick(lane)
        if (!item) {
          gate.leave(lane)
          break
        }
        worked = true
        let pause = 0
        try {
          pause = await items.work(item, lane, signal)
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
    for (const lane of queue.openLanes()) if (!lanesOn.has(lane)) void runLane(lane)
    if (lanesOn.size === 0) void settle()
  }

  /** No lane is on: either the run is through, or what is left can never start. */
  async function settle(): Promise<void> {
    if (settling || lanesOn.size > 0 || !state.run) return
    settling = true
    try {
      // Nothing can be waiting on anything now; anything left is stuck, and is put off rather than left hanging
      queue.putOffWaiting()
      await items.writeRest()
    } finally {
      settling = false
    }
    // Something was asked for while the ledgers were being written: the run goes on
    if (state.queue.length > 0 || lanesOn.size > 0) return kick()
    const { reason, everyone, done, failed } = state.run
    queue.end()
    items.forgetTries()
    stopping = false
    activity?.end()
    activity = null
    touch()
    onEnd({ reason, everyone, done, failed })
  }

  return {
    state,
    /** Stop was asked for, and the items in hand are not through: nothing new is taken in. */
    stopping: () => stopping,
    /** Take these in, starting a run when none is on. Resolves when they are through, with each one's end state by key. */
    add(asked: SyncItemBlock[], reason: 'auto' | 'user'): Promise<Record<string, SyncItemStateBlock>> {
      if (!state.run) {
        queue.begin(reason)
        abort = new AbortController()
        queue.reopen()
        activity = deps.activity?.(deps.label) ?? null
      }
      if (reason === 'user') {
        queue.byHand()
        for (const lane of state.parked.keys()) gate.answered(lane)
        queue.reopen()
      }
      const through = queue.add(asked, reason === 'user')
      touch()
      kick()
      return through
    },
    /** End the run after the items being worked on; what was waiting stays due. */
    stop(): void {
      if (!state.run) return
      stopping = true
      abort.abort()
      queue.putOffWaiting()
      touch()
      if (lanesOn.size === 0) void settle()
    },
    forgetRecent: queue.forgetRecent,
  }
}
