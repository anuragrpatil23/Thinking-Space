import { describe, expect, it } from 'vitest'
import { createSyncStoreBlock, SyncRecordUnreadableBlock, type SyncShelfBlock } from '@/services/lego_blocks/integrations/syncStoreBlock'
import { mergeEntriesBlock } from '@/services/lego_blocks/units/syncPlanBlock'

function shelf(files: Record<string, string> = {}) {
  const locked = new Set<string>()
  let writes = 0
  const s: SyncShelfBlock = {
    read: async (_root, name) => {
      await Promise.resolve()
      if (locked.has(name)) throw new Error('not downloaded')
      return files[name] ?? null
    },
    write: async (_root, name, text) => { await Promise.resolve(); writes += 1; files[name] = text },
  }
  return { files, locked, s, writes: () => writes }
}
const at = (h: number) => `2026-11-10T${String(h).padStart(2, '0')}:00:00.000Z`

describe('what two devices each know of one item', () => {
  it('keeps the later word', () => {
    expect(mergeEntriesBlock({ okAt: at(5), outcome: 'fetched' }, { okAt: at(7), outcome: 'no-new' })).toEqual({ okAt: at(7), outcome: 'no-new' })
    // It worked after the other device's failure: no failure is left
    expect(mergeEntriesBlock({ failedAt: at(6), error: 'x', fails: 1 }, { okAt: at(7), outcome: 'fetched' })).toEqual({ okAt: at(7), outcome: 'fetched' })
  })

  it('does not lose the last good sync to a device that only failed since', () => {
    const good = { okAt: at(5), outcome: 'fetched' as const, detail: '3 new days', version: 2 }
    const failed = { okAt: at(1), outcome: 'no-new' as const, failedAt: at(6), error: 'down', fails: 1 }
    const both = { ...good, failedAt: at(6), error: 'down', fails: 1 }
    expect(mergeEntriesBlock(good, failed)).toEqual(both)
    expect(mergeEntriesBlock(failed, good)).toEqual(both)
  })
})

describe('the records on disk', () => {
  it('adds to what another device saved, sorted, and writes nothing when nothing changed', async () => {
    const { s, files, writes } = shelf({ 'prices.json': JSON.stringify({ NVDA: { okAt: at(9) } }) })
    const store = createSyncStoreBlock(s)
    const both = await store.writeLedger('r', 'prices', { AAPL: { okAt: at(8) } })
    expect(Object.keys(both).sort()).toEqual(['AAPL', 'NVDA'])
    expect(Object.keys(JSON.parse(files['prices.json']))).toEqual(['AAPL', 'NVDA'])
    await store.writeLedger('r', 'prices', { AAPL: { okAt: at(8) } })
    expect(writes()).toBe(1)
  })

  it('loses neither of two saves made at once', async () => {
    const { s, files } = shelf()
    const store = createSyncStoreBlock(s)
    await Promise.all([store.writeLedger('r', 'p', { A: { okAt: at(1) } }), store.writeLedger('r', 'p', { B: { okAt: at(2) } })])
    expect(Object.keys(JSON.parse(files['p.json']))).toEqual(['A', 'B'])
  })

  it('tells "never written" from "cannot be read", and never writes over the second', async () => {
    const { s, files, locked } = shelf({ 'half.json': '{"A": {"ok', 'list.json': '[]', 'away.json': '{}' })
    locked.add('away.json')
    const store = createSyncStoreBlock(s)
    expect(await store.readLedger('r', 'none')).toEqual({})
    for (const name of ['half', 'list', 'away']) {
      const before = files[`${name}.json`]
      await expect(store.readLedger('r', name)).rejects.toThrow(SyncRecordUnreadableBlock)
      await expect(store.writeLedger('r', name, { B: { okAt: at(1) } })).rejects.toThrow(SyncRecordUnreadableBlock)
      expect(files[`${name}.json`]).toBe(before)
    }
  })

  it('starts a damaged record again only after keeping the old one', async () => {
    const { s, files, locked } = shelf({ 'half.json': '{"A": {"ok', 'fine.json': '{"A": {}}', 'away.json': '{"A": {}}' })
    const store = createSyncStoreBlock(s, { now: () => new Date(at(3)) })
    expect(await store.startAgain('r', 'half')).toEqual({})
    expect(files['half.damaged-2026-11-10T03-00-00-000Z.json']).toBe('{"A": {"ok')
    // Readable after all: nothing is thrown away
    expect(await store.startAgain('r', 'fine')).toEqual({ A: {} })
    // Its text cannot even be had: left alone
    locked.add('away.json')
    await expect(store.startAgain('r', 'away')).rejects.toThrow()
    expect(files['away.json']).toBe('{"A": {}}')
  })
})
