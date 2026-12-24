// What a sync engine knows, and its place in the vault: the things to keep up to date, a ledger for each
// dataset, and what was learned about the things. A record that cannot be read is never taken for an
// empty one, and saving adds to what another device wrote meanwhile (syncStoreBlock).

import { mergeLedgersBlock, type SyncEntryBlock, type SyncLedgerBlock, type SyncThingBlock } from '@/services/lego_blocks/units/syncPlanBlock'
import { createSyncBatchBlock } from '@/services/lego_blocks/units/syncBatchBlock'
import { syncErrorTextBlock, type SyncRosterBlock } from '@/services/lego_blocks/units/syncEngineTypesBlock'
import { SyncRecordUnreadableBlock, type SyncStoreBlock } from '@/services/lego_blocks/integrations/syncStoreBlock'

export interface SyncRecordsDepsBlock<T extends SyncThingBlock<F>, F extends object = object> {
  /** The things to keep up to date, `yours` being the ids known to be in the person's lists; setRoster replaces it */
  roster: SyncRosterBlock<T>
  now(): Date
  /** The folder the records are for; null when there is none (nothing is synced then) */
  root(): Promise<string | null>
  store: SyncStoreBlock<F>
  /** For an owner whose list has the person's own things and others: which are theirs, as their page last said */
  readYours?(root: string): Promise<string[]>
  /** Ids that count as the person's though no page has published them */
  tracked?(root: string): Promise<string[]>
}

export interface SyncKnownBlock<T> {
  root: string | null
  things: T[]
  byId: Map<string, T>
  ledgers: Record<string, SyncLedgerBlock>
  /** Datasets whose record is there and cannot be read, and why: not fetched until it can, or a person says so */
  unreadable: Map<string, string>
  /** Why the list of things could not be read */
  problem: string | null
  /** The list and the ledgers have been read */
  ready: boolean
}

export type SyncRecordsBlock<T extends SyncThingBlock<F>, F extends object = object> = ReturnType<typeof createSyncRecordsBlock<T, F>>

const LEDGER_WRITE_EVERY_MS = 20_000

/** `onMoved`: another vault was opened, and what is known is about that one now. `touch`: something changed. */
export function createSyncRecordsBlock<T extends SyncThingBlock<F>, F extends object = object>(
  deps: SyncRecordsDepsBlock<T, F>, { datasetIds, onMoved, touch }: { datasetIds(): Iterable<string>; onMoved(): void; touch(): void },
) {
  const { store } = deps
  let roster = deps.roster
  const known: SyncKnownBlock<T> = { root: null, things: [], byId: new Map(), ledgers: {}, unreadable: new Map(), problem: null, ready: false }
  const { unreadable } = known
  const unsaved = new Set<string>()
  /** What was recorded and is not in the vault yet, since its data is not */
  const held = createSyncBatchBlock()
  let facts: Record<string, F> = {}
  let factsUnsaved = false
  let lastWrite = 0
  let loading: Promise<void> | null = null

  async function readLedger(at: string, id: string): Promise<void> {
    try {
      known.ledgers[id] = await store.readLedger(at, id)
      unreadable.delete(id)
    } catch (err) {
      unreadable.set(id, syncErrorTextBlock(err))
    }
  }

  async function load(): Promise<void> {
    try {
      const at = (await deps.root())?.replace(/\/+$/, '') || null
      if (!at) {
        Object.assign(known, { root: null, things: [], byId: new Map() })
      } else {
        const moved = known.root !== null && known.root !== at
        const [published, tracked, learned] = await Promise.all([
          deps.readYours?.(at) ?? [],
          deps.tracked?.(at) ?? [],
          // What was learned about things only saves asking again; without it they are asked
          store.readFacts(at).catch((): Record<string, F> => ({})),
        ])
        const nextFacts = factsUnsaved && !moved ? facts : learned
        const list = (await roster(at, new Set([...published, ...tracked]))).map(c => (nextFacts[c.id] ? { ...c, facts: { ...nextFacts[c.id], ...c.facts } } : c))
        // Only now: a list that could not be read must not leave half a state that looks like nothing was ever fetched
        if (moved) {
          // Another vault: what was not saved belongs to the last one
          known.ledgers = {}
          unsaved.clear()
          held.clear()
          factsUnsaved = false
          onMoved()
        }
        facts = nextFacts
        // A ledger with unsaved entries is newer than its file
        await Promise.all([...datasetIds()].filter(id => !unsaved.has(id) && !held.has(id)).map(id => readLedger(at, id)))
        Object.assign(known, { root: at, things: list, byId: new Map(list.map(c => [c.id, c])) })
      }
      known.problem = null
      known.ready = true
    } catch (err) {
      known.problem = syncErrorTextBlock(err)
      throw err
    } finally {
      touch()
    }
  }
  const reload = () => (loading = load().catch(() => { loading = null }))

  async function save(): Promise<void> {
    const at = known.root
    if (!at) return
    lastWrite = deps.now().getTime()
    if (factsUnsaved) {
      factsUnsaved = false
      await store.writeFacts(at, facts).catch(() => { factsUnsaved = true })
    }
    const ids = [...unsaved]
    unsaved.clear()
    await Promise.all(ids.map(async (id) => {
      try {
        const saved = await store.writeLedger(at, id, held.savable(id, known.ledgers[id]))
        // With what another device wrote meanwhile, and what came in here during the save
        known.ledgers[id] = mergeLedgersBlock(saved, known.ledgers[id] ?? {})
        unreadable.delete(id)
      } catch (err) {
        unsaved.add(id)
        if (err instanceof SyncRecordUnreadableBlock) unreadable.set(id, syncErrorTextBlock(err))
      }
    }))
  }

  return {
    known: known as Readonly<SyncKnownBlock<T>>,
    /** Read, once. */
    loaded: () => loading ?? reload(),
    /** Read the vault again: another device may have synced. */
    reload,
    /** What was read no longer holds; the next to ask reads again. */
    forget(): void { loading = null },
    setRoster(next: SyncRosterBlock<T>): void { roster = next },
    /** Where one thing stands for one dataset. `inBatch`: its data is not written yet, so neither is this. */
    write(dataset: string, id: string, entry: SyncEntryBlock, inBatch = false): void {
      if (inBatch || held.has(dataset, id)) held.hold(dataset, id, known.ledgers[dataset]?.[id], deps.now().getTime())
      else unsaved.add(dataset)
      known.ledgers[dataset] = { ...known.ledgers[dataset], [id]: entry }
    },
    hasBatch: (dataset: string) => held.has(dataset),
    /** A long run writes its batches now and then too, or a quit would cost all of it. */
    batchDue: (dataset: string) => held.waitsLonger(dataset, LEDGER_WRITE_EVERY_MS, deps.now().getTime()),
    /** What is in a dataset's batch now, to say how writing it went. */
    batch(dataset: string) {
      const letGo = held.take(dataset)
      return {
        written(): void { if (letGo(known.ledgers[dataset])) unsaved.add(dataset) },
        /** They are as due as they were before. */
        lost(): void {
          known.ledgers[dataset] = letGo(known.ledgers[dataset]) ?? known.ledgers[dataset]
          touch()
        },
      }
    },
    learn(thing: T, learned: Partial<F>): void {
      facts = { ...facts, [thing.id]: { ...facts[thing.id], ...learned } }
      thing.facts = facts[thing.id]
      factsUnsaved = true
    },
    save,
    /** For a long run, which saves now and then: there is something to save, and the last time is a while ago. */
    saveDue: () => unsaved.size > 0 && deps.now().getTime() - lastWrite > LEDGER_WRITE_EVERY_MS,
    /** A person asked for a dataset whose record cannot be read: it gets a new one, the old one is kept. */
    async startAgain(id: string): Promise<void> {
      try {
        known.ledgers[id] = await store.startAgain(known.root!, id)
        held.drop(id)
        unreadable.delete(id)
      } catch (err) {
        unreadable.set(id, syncErrorTextBlock(err))
      }
    },
  }
}
