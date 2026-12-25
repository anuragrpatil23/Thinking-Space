import { describe, expect, it, vi } from 'vitest'
import { syncDatasetRowBlock, syncNowhereBlock } from '@/components/lego_blocks/units/syncEngineViewBlock'
import type { SyncDatasetViewBlock, SyncSnapshotBlock } from '@/services/orchestrators/syncEngineOrch'

const tally = { total: 2, fresh: 2, due: 0, failed: 0, lastAt: null }
const view = (id: string, has: string[], lacks: string[]) => ({
  id, label: id, about: '', cadence: 'daily', available: true, yours: tally, everyone: tally, failures: [], waiting: 0, waitingYours: 0, working: null,
  cells: has.map(one => ({ id: one, state: 'fresh' })), nothing: { words: `Not at ${id}`, ids: lacks },
}) as unknown as SyncDatasetViewBlock
const snap = { canSync: true, names: {}, datasets: [view('Prices', ['A'], ['B', 'X']), view('News', ['A', 'B'], ['X']), view('Filings', ['A', 'B', 'X'], [])] } as unknown as SyncSnapshotBlock

describe('what the sources have nothing for', () => {
  it('stands under its source when only that one lacks it, and once at the foot when several do', () => {
    const words = { things: ['thing', 'things'] as [string, string] }
    const rows = snap.datasets.map(d => syncDatasetRowBlock(d, snap, 'everyone', words, vi.fn()))
    expect(rows.map(row => row.nothing?.text)).toEqual(['Not at Prices: B', undefined, undefined])
    const run = vi.fn()
    const lines = syncNowhereBlock(snap, run)
    expect(lines.map(line => [line.text, line.sources])).toEqual([['Nothing at 2 of 3 sources: X', ['Prices', 'News']]])
    lines[0].again.onClick()
    expect(run).toHaveBeenCalledWith(['Prices', 'News'], ['X'])
  })
})
