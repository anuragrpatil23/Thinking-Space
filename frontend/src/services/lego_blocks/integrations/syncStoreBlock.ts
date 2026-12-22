// Where a sync engine keeps its records, for any owner: one small JSON file per kind of data
// (what was fetched for each thing, and when), in a folder of the vault so every device knows
// what has already been fetched, or on this device alone for things that are only true of it.
//
// Three promises, each one a way such records go wrong without a sound:
//   - a record that cannot be read is an error, never "nothing fetched yet": read as empty, it
//     would send everything to be fetched again and then be written over;
//   - saving adds to what is on disk, entry by entry, the newer one winning, so two devices that
//     sync at the same time do not erase each other's work (mergeLedgersBlock);
//   - a file is written only when its text changed, sorted, so the same facts are the same file.
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { mergeLedgersBlock, type SyncLedgerBlock } from '@/services/lego_blocks/units/syncPlanBlock'

/** The record is there and cannot be used. */
export class SyncRecordUnreadableBlock extends Error {}

export interface SyncStoreBlock<F extends object = object> {
  /** Throws SyncRecordUnreadableBlock when the record is there but cannot be read. */
  readLedger(root: string, dataset: string): Promise<SyncLedgerBlock>
  /** Adds `ledger` to what is saved and returns the two together. */
  writeLedger(root: string, dataset: string, ledger: SyncLedgerBlock): Promise<SyncLedgerBlock>
  /** Start an unreadable record again, keeping the old text beside it. Returns the record if it can be read after all. */
  startAgain(root: string, dataset: string): Promise<SyncLedgerBlock>
  readFacts(root: string): Promise<Record<string, F>>
  writeFacts(root: string, facts: Record<string, F>): Promise<void>
}

/** The files under a store, for an owner that keeps something more beside the ledgers. */
export interface SyncFilesBlock {
  /** The object in `name`, or null when there is no such file. */
  readJson(root: string, name: string): Promise<Record<string, unknown> | null>
  writeJson(root: string, name: string, value: unknown): Promise<void>
}

/** The least a store needs of the place it writes to. */
export interface SyncShelfBlock {
  /** The text, or null when there is nothing there. Throws when it is there and cannot be read. */
  read(root: string, name: string): Promise<string | null>
  write(root: string, name: string, text: string): Promise<void>
}

const byKey = ([a]: [string, unknown], [b]: [string, unknown]) => a.localeCompare(b)
const textOf = (value: unknown) => `${JSON.stringify(value, null, 1)}\n`
const reasonOf = (err: unknown) => (err instanceof Error ? err.message : String(err))

/** Files in a vault folder, `folder(root)`. */
export function vaultSyncShelfBlock(folder: (root: string) => string): SyncShelfBlock {
  return {
    async read(root, name) {
      const fs = getVaultFS()
      const path = `${folder(root)}/${name}`
      if (await fs.exists(path)) return fs.read(path)
      // "No" is also what a file that may not be opened gets: the folder's list tells the two apart
      const listed = await fs.list(folder(root)).catch(() => null)
      if (listed?.files.some(f => f.split('/').pop() === name)) throw new Error('the file is there but may not be opened')
      return null
    },
    async write(root, name, text) {
      const fs = getVaultFS()
      const dir = folder(root)
      if (!(await fs.exists(dir))) await fs.mkdir(dir)
      await fs.write(`${dir}/${name}`, text)
    },
  }
}

/** This device's own storage, under `key`: for what is only true here (the clones on this Mac). */
export function deviceSyncShelfBlock(key: string): SyncShelfBlock {
  return {
    read: async (root, name) => window.localStorage.getItem(`${key}:${root}:${name}`),
    write: async (root, name, text) => window.localStorage.setItem(`${key}:${root}:${name}`, text),
  }
}

export function createSyncStoreBlock<F extends object = object>(
  shelf: SyncShelfBlock,
  { factsName = '_facts.json', now = () => new Date() }: { factsName?: string; now?: () => Date } = {},
): SyncStoreBlock<F> & SyncFilesBlock {
  // One writer at a time per file: a save reads, adds and writes, and two at once would lose one
  const turns = new Map<string, Promise<unknown>>()
  function inTurn<T>(key: string, work: () => Promise<T>): Promise<T> {
    const next = (turns.get(key) ?? Promise.resolve()).then(work, work)
    const settled = next.catch(() => undefined)
    turns.set(key, settled)
    void settled.then(() => { if (turns.get(key) === settled) turns.delete(key) })
    return next
  }

  async function readJson(root: string, name: string): Promise<Record<string, unknown> | null> {
    let text: string | null
    try {
      text = await shelf.read(root, name)
    } catch (err) {
      throw new SyncRecordUnreadableBlock(`${name} could not be opened (${reasonOf(err)})`)
    }
    if (text === null) return null
    let parsed: unknown
    try { parsed = JSON.parse(text) } catch { throw new SyncRecordUnreadableBlock(`${name} is damaged`) }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new SyncRecordUnreadableBlock(`${name} is damaged`)
    return parsed as Record<string, unknown>
  }

  async function writeJson(root: string, name: string, value: unknown): Promise<void> {
    const text = textOf(value)
    // An identical rewrite would still be uploaded again
    if ((await shelf.read(root, name).catch(() => null)) === text) return
    await shelf.write(root, name, text)
  }

  const ledgerName = (dataset: string) => `${dataset}.json`
  const readLedger = async (root: string, dataset: string) => ((await readJson(root, ledgerName(dataset))) ?? {}) as SyncLedgerBlock
  const saveLedger = async (root: string, dataset: string, ledger: SyncLedgerBlock) => {
    await writeJson(root, ledgerName(dataset), Object.fromEntries(Object.entries(ledger).sort(byKey)))
    return ledger
  }

  return {
    readJson,
    writeJson: (root, name, value) => inTurn(`${root}/${name}`, () => writeJson(root, name, value)),
    readLedger,
    writeLedger: (root, dataset, ledger) => inTurn(`${root}/${ledgerName(dataset)}`, async () =>
      saveLedger(root, dataset, mergeLedgersBlock(await readLedger(root, dataset), ledger))),
    startAgain: (root, dataset) => inTurn(`${root}/${ledgerName(dataset)}`, async () => {
      try {
        return await readLedger(root, dataset)
      } catch (err) {
        if (!(err instanceof SyncRecordUnreadableBlock)) throw err
      }
      // Kept first; when even its text cannot be had, this throws and nothing is written
      const old = await shelf.read(root, ledgerName(dataset))
      const stamp = now().toISOString().replace(/[:.]/g, '-')
      if (old !== null) await shelf.write(root, `${dataset}.damaged-${stamp}.json`, old)
      return saveLedger(root, dataset, {})
    }),
    readFacts: async root => ((await readJson(root, factsName)) ?? {}) as Record<string, F>,
    writeFacts: (root, facts) => inTurn(`${root}/${factsName}`, async () => {
      const saved = ((await readJson(root, factsName)) ?? {}) as Record<string, F>
      const all = { ...saved }
      for (const [id, known] of Object.entries(facts)) all[id] = { ...saved[id], ...known }
      await writeJson(root, factsName, Object.fromEntries(Object.entries(all).sort(byKey)))
    }),
  }
}
