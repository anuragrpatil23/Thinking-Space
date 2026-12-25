// Works one item of a sync run: fetches it, and writes down how that ended. What waits is syncQueueBlock's.

import { recordFailureBlock, recordResultBlock, type SyncResultBlock, type SyncThingBlock } from '@/services/lego_blocks/units/syncPlanBlock'
import {
  SyncAwayError,
  SyncLaneStopBlock,
  SyncNeedsYouError,
  SyncNotCoveredError,
  SyncSourceError,
  syncErrorTextBlock,
  type SyncDatasetBlock,
  type SyncQueuedBlock,
} from '@/services/lego_blocks/units/syncEngineTypesBlock'
import { endedWorkBlock } from '@/services/lego_blocks/units/endedWorkBlock'
import type { SyncQueueBlock } from '@/services/lego_blocks/units/syncQueueBlock'
import type { SyncSiteGateBlock } from '@/services/lego_blocks/units/syncSiteGateBlock'
import type { SyncRecordsBlock } from '@/services/lego_blocks/integrations/syncRecordsBlock'

const TRIES_PER_RUN = 2
const LIMIT_STRIKES = 3
const LIMIT_COOL_MS = 20_000
const ITEM_LIMIT_MS = 30 * 60 * 1000
const LIMITED = /\b429\b|too many requests|rate.?limit|limiting requests/i

export function createSyncItemWorkBlock<T extends SyncThingBlock<F>, F extends object = object>(
  { datasets, records, queue, gate, now, onSaved }: {
    datasets: ReadonlyMap<string, SyncDatasetBlock<T, F>>
    records: SyncRecordsBlock<T, F>
    queue: SyncQueueBlock
    gate: SyncSiteGateBlock
    now(): Date
    /** A thing's files changed */
    onSaved(id: string, dataset: string): void
  },
) {
  const { known } = records
  /** How often each item failed in this run */
  const tries = new Map<string, number>()

  const fetchItem = (item: SyncQueuedBlock, dataset: SyncDatasetBlock<T, F>, thing: T | null, stopped: AbortSignal): Promise<SyncResultBlock<F>> =>
    endedWorkBlock(signal => dataset.sync(thing, { root: known.root!, signal, byHand: item.byHand }), stopped, dataset.limitMs ?? ITEM_LIMIT_MS)
      .catch((err: unknown) => {
        // Nothing there for this thing: not a failure
        if (err instanceof SyncNotCoveredError) return { outcome: 'not-covered' as const, detail: syncErrorTextBlock(err), again: err.again }
        throw err
      })

  /** The item did not come through: once more, written down, or left due. Returns how long the lane should rest. */
  function failed(item: SyncQueuedBlock, dataset: SyncDatasetBlock<T, F>, err: unknown, isStopped: boolean): number {
    const { lane } = dataset
    const message = syncErrorTextBlock(err)
    const raw = err instanceof SyncSourceError ? err.raw : undefined
    const isAway = err instanceof SyncAwayError
    const needsYou = err instanceof SyncNeedsYouError
    const laneStop = needsYou || err instanceof SyncLaneStopBlock
    const tried = (tries.get(item.key) ?? 0) + 1
    tries.set(item.key, tried)
    if (isAway || isStopped) {
      // Out of reach, or stopped by hand: nothing was learned, so nothing is written down
      queue.putOff(item)
    } else if (!laneStop && tried < TRIES_PER_RUN) {
      queue.again(item, message)
    } else {
      records.write(dataset.id, item.id, recordFailureBlock(known.ledgers[dataset.id]?.[item.id], message, now().toISOString(), needsYou, raw))
      queue.finish(item, 'failed', message)
    }
    if (isAway) {
      queue.holdUp(item.key, true)
      queue.park(lane, message, 'away')
    } else if (laneStop) {
      queue.park(lane, message)
    } else if (LIMITED.test(`${message} ${raw ?? ''}`)) {
      const n = gate.limited(lane)
      if (n < LIMIT_STRIKES) return LIMIT_COOL_MS * n
      queue.park(lane, `${dataset.label}: the site is limiting requests. The rest waits for the next check.`)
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
      queue.park(dataset.lane, `${dataset.label}: what was fetched could not be saved. ${syncErrorTextBlock(err)}`)
    }
  }

  return {
    /** Works one item; returns how long the lane should rest before its next. */
    async work(item: SyncQueuedBlock, lane: string, stopped: AbortSignal): Promise<number> {
      const dataset = datasets.get(item.dataset)!
      const thing = item.id ? known.byId.get(item.id) ?? null : null
      if (item.id && !thing) {
        queue.putOff(item)
        return 0
      }
      if (thing && !dataset.covers(thing)) {
        // Learned since the plan was made (a fund, a foreign listing): not this dataset's
        queue.finish(item, 'current', undefined, true)
        return 0
      }
      let pause = 0
      const release = queue.take(lane, item)
      try {
        const result = await fetchItem(item, dataset, thing, stopped)
        if (result.facts && thing) records.learn(thing, result.facts)
        records.write(dataset.id, item.id, recordResultBlock(result, now().toISOString(), dataset.version), Boolean(dataset.flush))
        queue.holdUp(item.key, false)
        gate.answered(lane)
        if (result.outcome !== 'current') pause = dataset.paceMs ?? 0
        release()
        queue.finish(item, result.outcome, result.detail)
        if (result.outcome === 'fetched') onSaved(item.id, dataset.id)
      } catch (err) {
        release()
        pause = failed(item, dataset, err, stopped.aborted)
      }
      // The dataset's last item of the run, or a while since it wrote
      if (dataset.flush && (queue.hadLast(dataset.id) || records.batchDue(dataset.id))) await flush(dataset)
      if (records.saveDue()) await records.save()
      return stopped.aborted ? 0 : pause
    },
    /** Nothing is worked on any more: write the batches whose last items were put off (Stop, a lane that stopped), and the records. */
    async writeRest(): Promise<void> {
      for (const dataset of datasets.values()) if (records.hasBatch(dataset.id)) await flush(dataset)
      await records.save()
    },
    /** The run is over; the next one tries afresh. */
    forgetTries(): void { tries.clear() },
  }
}
