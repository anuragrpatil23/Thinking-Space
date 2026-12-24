import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { readMirroredMonthsBlock, writeMirroredMonthsBlock } from '@/services/lego_blocks/integrations/aiActivitySnapshotStoreBlock'
import type { ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'

const row = (month: string, fingerprint: string) =>
  ({ month, fingerprint, sessions: { [month]: { path: month } as unknown as ParsedSession }, updatedAt: 1, hash: `h${fingerprint}` })
const months = async (now: Record<string, string>, version = 22, root = '/vault') =>
  (await readMirroredMonthsBlock(version, root, new Map(Object.entries(now)))).map(({ month, hash }) => `${month} ${hash}`)

describe('the mirrored months', () => {
  it('gives each month whose file is as it was, and forgets one that has no file any more', async () => {
    await writeMirroredMonthsBlock(22, '/vault', [row('2026-08', 'a'), row('2026-09', 'b'), row('2026-10', 'c')], ['2026-08', '2026-09', '2026-10'])
    expect(await months({ '2026-08': 'a', '2026-09': 'other', '2026-10': 'c' })).toEqual(['2026-08 ha', '2026-10 hc'])
    // One written again leaves the others as they are
    await writeMirroredMonthsBlock(22, '/vault', [row('2026-10', 'd')], ['2026-09', '2026-10'])
    expect(await months({ '2026-08': 'a', '2026-09': 'b', '2026-10': 'd' })).toEqual(['2026-09 hb', '2026-10 hd'])
  })

  it('gives nothing of another version or another vault', async () => {
    await writeMirroredMonthsBlock(22, '/vault', [row('2026-10', 'c')], ['2026-10'])
    expect(await months({ '2026-10': 'c' }, 23)).toEqual([])
    expect(await months({ '2026-10': 'c' }, 22, '/other')).toEqual([])
  })
})
