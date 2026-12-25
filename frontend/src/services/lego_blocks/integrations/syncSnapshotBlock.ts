// What the sync panel reads, worked out from what is known and where the run stands.

import {
  entryDueBlock,
  entryFailingBlock,
  isYoursBlock,
  nothingThereBlock,
  syncKeyBlock,
  tallyBlock,
  type SyncDayStartBlock,
  type SyncThingBlock,
} from '@/services/lego_blocks/units/syncPlanBlock'
import type { SyncCellStateBlock, SyncDatasetBlock, SyncDatasetViewBlock, SyncSnapshotBlock } from '@/services/lego_blocks/units/syncEngineTypesBlock'
import type { SyncKnownBlock } from '@/services/lego_blocks/integrations/syncRecordsBlock'
import type { SyncRunStateBlock } from '@/services/lego_blocks/units/syncQueueBlock'

const FAILURES_SHOWN = 40

export const EMPTY_SYNC_SNAPSHOT_BLOCK: SyncSnapshotBlock = { ready: false, canSync: false, things: { yours: 0, everyone: 0 }, datasets: [], run: null, left: { yours: 0, others: 0 }, working: [], recent: [], notices: [], away: [], problem: null, names: {} }

export function syncSnapshotBlock<T extends SyncThingBlock<F>, F extends object>(
  datasets: ReadonlyMap<string, SyncDatasetBlock<T, F>>, known: Readonly<SyncKnownBlock<T>>, state: Readonly<SyncRunStateBlock>, now: Date, dayStart: SyncDayStartBlock,
): SyncSnapshotBlock {
  const { things, byId } = known
  const { queue, working, pending, run } = state
  const yours = things.filter(isYoursBlock)
  const views = [...datasets.values()].sort((a, b) => a.order - b.order).map((d): SyncDatasetViewBlock => {
    const ledger = known.ledgers[d.id]
    const failures = Object.entries(ledger ?? {})
      .filter(([id, entry]) => entryFailingBlock(entry) && (d.job ? id === '' : Boolean(byId.get(id) && d.covers(byId.get(id)!))))
      .map(([id, entry]) => ({ id, error: entry.error ?? 'failed', ...(entry.raw ? { raw: entry.raw } : {}), at: entry.failedAt!, yours: byId.has(id) && isYoursBlock(byId.get(id)!) }))
      .sort((a, b) => Number(b.yours) - Number(a.yours) || a.id.localeCompare(b.id))
    const on = [...working.values()].find(i => i.dataset === d.id)
    const covered = d.job ? [] : yours.filter(c => !c.uncounted && d.covers(c))
    // Asked again just now, it has its mark back
    const isNothing = (id: string) => nothingThereBlock(ledger?.[id], now) && !pending.has(syncKeyBlock(d.id, id)) && on?.key !== syncKeyBlock(d.id, id)
    const nothing = covered.map(c => c.id).filter(isNothing).sort((a, b) => a.localeCompare(b))
    const cells = covered.filter(c => !isNothing(c.id)).map((c) => {
      const key = syncKeyBlock(d.id, c.id)
      const entry = ledger?.[c.id]
      const state: SyncCellStateBlock = on?.key === key ? 'working' : pending.has(key) ? 'waiting'
        : entryFailingBlock(entry) ? 'failed' : entryDueBlock(entry, d.cadence, now, dayStart, d.version) ? 'due' : entry ? 'fresh' : 'never'
      return { id: c.id, state }
    }).sort((a, b) => a.id.localeCompare(b.id))
    return {
      id: d.id,
      label: d.label,
      about: d.about,
      cadence: d.cadence,
      available: d.available(),
      yours: d.job ? { total: 0, fresh: 0, due: 0, failed: 0, lastAt: null } : tallyBlock(d, yours, ledger, now, dayStart),
      everyone: tallyBlock(d, things, ledger, now, dayStart),
      waiting: queue.reduce((n, i) => n + Number(i.dataset === d.id), 0),
      waitingYours: queue.reduce((n, i) => n + Number(i.dataset === d.id && i.yours), 0),
      working: on ? on.id : null,
      failures: failures.slice(0, FAILURES_SHOWN),
      cells,
      nothing: { words: d.nothingWords ?? 'Nothing there', ids: nothing, ...(nothing.length > 0 && ledger?.[nothing[0]]?.detail ? { detail: ledger[nothing[0]].detail } : {}) },
    }
  })
  const leftYours = new Set<string>()
  const leftOthers = new Set<string>()
  for (const item of [...queue, ...working.values()]) if (item.id) (item.yours ? leftYours : leftOthers).add(item.id)
  return {
    ready: known.ready,
    canSync: views.some(v => v.available),
    things: { yours: yours.filter(c => !c.uncounted).length, everyone: things.filter(c => !c.uncounted).length },
    datasets: views,
    run: run && { reason: run.reason, startedAt: run.startedAt, total: run.total, done: run.done, failed: run.failed },
    left: { yours: leftYours.size, others: leftOthers.size },
    working: [...working.values()].map(i => ({ dataset: i.dataset, id: i.id })),
    recent: state.recent,
    notices: [
      ...state.parked.values(),
      ...[...known.unreadable].map(([id, why]) => `${datasets.get(id)?.label ?? id}: its record cannot be read, so it is not fetched on its own. ${why}. Fetch it yourself to start a new record; the old one is kept.`),
    ],
    away: [...state.away.values()],
    problem: known.problem,
    names: Object.fromEntries(things.filter(c => c.label).map(c => [c.id, c.label!])),
  }
}
