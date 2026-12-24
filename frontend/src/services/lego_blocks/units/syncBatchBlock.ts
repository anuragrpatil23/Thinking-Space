// What a sync engine recorded of things whose data is still in their dataset's batch (its `flush` writes
// it). The file gets such an entry only once the batch is written: a quit in between must not leave a
// record of something that is nowhere.

import type { SyncEntryBlock, SyncLedgerBlock } from '@/services/lego_blocks/units/syncPlanBlock'

/** An entry held back: what stood there before it, and since when it waits. */
interface HeldEntryBlock { before: SyncEntryBlock | undefined; since: number }

/** The ledger with these entries as they were. */
function withoutBlock(ledger: SyncLedgerBlock | undefined, entries: Iterable<[string, HeldEntryBlock]>): SyncLedgerBlock {
  const out = { ...ledger }
  for (const [id, { before }] of entries) {
    if (before) out[id] = before
    else delete out[id]
  }
  return out
}

export function createSyncBatchBlock() {
  const held = new Map<string, Map<string, HeldEntryBlock>>()

  return {
    has: (dataset: string, id?: string): boolean => (id === undefined ? held.has(dataset) : Boolean(held.get(dataset)?.has(id))),
    /** Hold back what is about to be recorded; `before` is what stands there now. */
    hold(dataset: string, id: string, before: SyncEntryBlock | undefined, now: number): void {
      const batch = held.get(dataset) ?? new Map<string, HeldEntryBlock>()
      held.set(dataset, batch)
      batch.set(id, { before, since: now, ...batch.get(id) })
    },
    /** The oldest waits longer than this. */
    waitsLonger: (dataset: string, ms: number, now: number): boolean => [...held.get(dataset)?.values() ?? []].some(h => now - h.since > ms),
    /** The ledger as it may be saved. */
    savable: (dataset: string, ledger: SyncLedgerBlock | undefined): SyncLedgerBlock => withoutBlock(ledger, held.get(dataset) ?? []),
    /**
     * Take what is held for a dataset now; what comes in later is the next batch's. Call the answer when
     * its write has ended: it lets go of those not replaced or dropped since, and gives the ledger without them, or null when there are none.
     */
    take(dataset: string) {
      const entries = [...held.get(dataset) ?? []]
      return (ledger: SyncLedgerBlock | undefined): SyncLedgerBlock | null => {
        const batch = held.get(dataset)
        const mine = entries.filter(([id, entry]) => batch?.get(id) === entry)
        for (const [id] of mine) batch!.delete(id)
        if (batch?.size === 0) held.delete(dataset)
        return mine.length > 0 ? withoutBlock(ledger, mine) : null
      }
    },
    drop(dataset: string): void { held.delete(dataset) },
    clear(): void { held.clear() },
  }
}
