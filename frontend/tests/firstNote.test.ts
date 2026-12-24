import { describe, expect, it } from 'vitest'
import { isBeforeFirstNoteBlock } from '@/services/lego_blocks/integrations/firstNoteBlock'
import { HOME_SEED_TILES_BLOCK } from '@/services/lego_blocks/units/homeSeedTilesBlock'

type Folder = { files: string[]; folders: string[] }
const ask = (vault: Record<string, Folder>, board: unknown = null, inbox: unknown[] = []) => isBeforeFirstNoteBlock({
  fs: { list: async path => { if (!vault[path]) throw new Error('no answer'); return vault[path] } },
  readBoard: async () => board as never,
  readInbox: async () => inbox,
})
const EMPTY = { '': { files: ['.DS_Store'], folders: ['.thinking-space', 'Ideas'] }, Ideas: { files: [], folders: [] } }

describe('Home before the first note', () => {
  it('is for a folder with nothing of the person in it, also once the board has written its starters', async () => {
    expect(await ask(EMPTY)).toBe(true)
    expect(await ask(EMPTY, HOME_SEED_TILES_BLOCK.map(tile => ({ ...tile })))).toBe(true)
  })
  it('is also for a board from when a starter lay over the moon', async () => {
    expect(await ask(EMPTY, HOME_SEED_TILES_BLOCK.map(tile => tile.id === 'seed-2' ? { ...tile, x: 2080, y: 780 } : { ...tile }))).toBe(true)
  })
  it('is over with the first file, however deep, and with one that iCloud has not brought down', async () => {
    expect(await ask({ ...EMPTY, Ideas: { files: ['a.md'], folders: [] } })).toBe(false)
    expect(await ask({ ...EMPTY, Ideas: { files: ['.a.md.icloud'], folders: [] } })).toBe(false)
  })
  it('never lies over a board somebody used', async () => {
    const [first, ...rest] = HOME_SEED_TILES_BLOCK
    expect(await ask(EMPTY, [{ ...first, text: 'mine' }, ...rest])).toBe(false)
    expect(await ask(EMPTY, [{ ...first, x: first.x + 40 }, ...rest])).toBe(false)
    expect(await ask(EMPTY, [...HOME_SEED_TILES_BLOCK, { ...first, id: 'tile-1' }])).toBe(false)
    expect(await ask(EMPTY, null, [{ id: 'jotted' }])).toBe(false)
  })
  it('does not take a folder that does not answer for an empty one', async () => {
    await expect(ask({ '': { files: [], folders: ['Gone'] } })).rejects.toThrow()
  })
})
