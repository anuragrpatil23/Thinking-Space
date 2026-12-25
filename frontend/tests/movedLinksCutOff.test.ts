// @vitest-environment jsdom
// An app that ends between a move and the mending of the links finishes at the next start
// (docs/contracts/DURABILITY.md): no note is left pointing nowhere with nobody told.
import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { beforeEach, expect, it, vi } from 'vitest'

import { bulkUpsertLinks, clearAllLinks, replaceVaultAssetIndex, replaceVaultFileIndex } from '@/services/lego_blocks/integrations/dbBlock'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { resetHeldMovesBlock, unfinishedMovesBlock } from '@/services/lego_blocks/integrations/movedLinksJournalBlock'
import { resetTabWriteTurnsBlock } from '@/services/lego_blocks/units/tabWritesBlock'
import { finishMovedLinksOrch, moveWithLinksOrch } from '@/services/orchestrators/movedPathReferencesOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const told = vi.hoisted(() => [] as string[])
vi.mock('@/services/lego_blocks/units/debugLogBlock', async original => ({ ...await original<object>(), tellFailureBlock: (words: string) => { told.push(words) } }))
vi.mock('@/services/orchestrators/vaultSyncOrch', () => ({ syncSingleFile: async () => true }))

const START = {
  'a.md': 'See [[old/plan]]\n',
  'b.md': 'And [p](old/plan.md)\n',
  'top.md': 'Top\n',
  'old/plan.md': 'The plan\n',
  // Read as from `old` a second time, its link after a move two folders down would lead to decoy.md
  'old/inside.md': 'Up to [t](../top.md)\n',
}
let vault = createMemoryVaultFsBlock()
const files = () => Object.fromEntries([...vault.files].sort())
const never = () => new Promise<never>(() => {})

const JOURNAL = 'ThinkingSpaceMovedLinks'
/** Everything the journal holds, its marks for single notes too. */
async function leftWrittenDown(): Promise<number> {
  const journal = await new Dexie(JOURNAL).open()
  const counts = await Promise.all(journal.tables.map(table => table.count()))
  journal.close()
  return counts.reduce((sum, one) => sum + one, localStorage.length)
}
async function emptyJournal() {
  await unfinishedMovesBlock() // made, if it was not
  const journal = await new Dexie(JOURNAL).open()
  await Promise.all(journal.tables.map(table => table.clear()))
  journal.close()
}

/** What the index is told by a sync: the files as they are, and no link to a place that is gone. */
async function syncIndex() {
  await replaceVaultFileIndex([...vault.files.keys()].map(path => ({ path, size: 1, mtime: 1 })))
  await clearAllLinks()
}
function relocate(from: string, to: string) {
  for (const [path, text] of [...vault.files]) {
    if (path !== from && !path.startsWith(`${from}/`)) continue
    vault.files.delete(path)
    vault.files.set(to + path.slice(from.length), text)
  }
}
/** The app ends: what waited waits for ever, and nothing the old window held is held. */
async function restart() {
  vault = createMemoryVaultFsBlock(files())
  setVaultFSInstance(vault.fs)
  resetHeldMovesBlock()
  resetTabWriteTurnsBlock()
  await syncIndex()
  await finishMovedLinksOrch()
}
/** Moves, and the app ends when it is about to write its `at`th note. */
async function cutOffAtWrite(at: number, from: string, to: string) {
  const write = vault.fs.write.bind(vault.fs)
  let written = 0
  const reached = new Promise<void>((resolve) => {
    vault.fs.write = async (path, data) => {
      written += 1
      if (written === at) { resolve(); return never() }
      return write(path, data)
    }
  })
  void moveWithLinksOrch(from, to, async () => relocate(from, to))
  await reached
}

beforeEach(async () => {
  told.length = 0
  localStorage.clear()
  await emptyJournal()
  resetHeldMovesBlock()
  resetTabWriteTurnsBlock()
  vault = createMemoryVaultFsBlock(START)
  resetVaultFSInstance()
  setVaultFSInstance(vault.fs)
  await syncIndex()
  await replaceVaultAssetIndex([])
  await bulkUpsertLinks([
    { sourceFilePath: 'a.md', targetFilePath: 'old/plan.md', rawText: '', linkType: 'wikilink' },
    { sourceFilePath: 'b.md', targetFilePath: 'old/plan.md', rawText: '', linkType: 'markdown' },
    { sourceFilePath: 'old/inside.md', targetFilePath: 'top.md', rawText: '', linkType: 'markdown' },
  ])
})

const MOVED = {
  'a.md': 'See [[x/y/new/plan]]\n',
  'b.md': 'And [p](x/y/new/plan.md)\n',
  'top.md': 'Top\n',
  'x/y/new/plan.md': 'The plan\n',
  'x/y/new/inside.md': 'Up to [t](../../../top.md)\n',
}

it('nothing is left written down after a move that was finished', async () => {
  await (await moveWithLinksOrch('old', 'x/y/new', async () => relocate('old', 'x/y/new'))).mended
  expect(files()).toEqual(MOVED)
  expect(await leftWrittenDown()).toBe(0)
})

it.each([1, 2, 3])('ended before note %i was written, the next start mends the rest, and a second one changes nothing', async (at) => {
  await cutOffAtWrite(at, 'old', 'x/y/new')
  await restart()
  expect(files()).toEqual(MOVED)
  expect(await leftWrittenDown()).toBe(0)
  await restart()
  expect(files()).toEqual(MOVED)
  expect(told).toEqual([])
})

it('ended after the last note was written and before that was noted, it does no harm', async () => {
  // A file stands where the mended link would lead if it were read as from the old place again
  vault.files.set('deep/old/inside.md', 'Up to [t](../top.md)\n')
  vault.files.set('deep/top.md', 'Deep top\n')
  vault.files.set('top.md', 'Top\n')
  await syncIndex()
  await bulkUpsertLinks([{ sourceFilePath: 'deep/old/inside.md', targetFilePath: 'deep/top.md', rawText: '', linkType: 'markdown' }])
  const write = vault.fs.write.bind(vault.fs)
  await new Promise<void>((written) => {
    vault.fs.write = async (path, data) => { await write(path, data); written(); return never() }
    void moveWithLinksOrch('deep/old', 'new', async () => relocate('deep/old', 'new'))
  })
  const mended = vault.files.get('new/inside.md')
  expect(mended).toBe('Up to [t](../deep/top.md)\n')
  // `../deep/top.md` read from deep/old is deep/deep/top.md, which is there by now
  vault.files.set('deep/deep/top.md', 'Another\n')
  expect(await unfinishedMovesBlock()).toHaveLength(1)
  await restart()
  expect(vault.files.get('new/inside.md')).toBe(mended)
  expect(await leftWrittenDown()).toBe(0)
})

it('moved on in the app before the first was finished: every link leads to where it is now', async () => {
  await cutOffAtWrite(1, 'old', 'mid')
  resetHeldMovesBlock()
  resetTabWriteTurnsBlock()
  vault = createMemoryVaultFsBlock(files())
  setVaultFSInstance(vault.fs)
  await (await moveWithLinksOrch('mid', 'x/y/new', async () => relocate('mid', 'x/y/new'))).mended
  expect(files()).toEqual(MOVED)
  expect(await leftWrittenDown()).toBe(0)
})

it('both moves cut off, the next start goes through them in order', async () => {
  await cutOffAtWrite(1, 'old', 'mid')
  await moveWithLinksOrch('mid', 'x/y/new', async () => relocate('mid', 'x/y/new')) // waits behind the first
  expect(await unfinishedMovesBlock()).toHaveLength(2)
  await restart()
  expect(files()).toEqual(MOVED)
  expect(await leftWrittenDown()).toBe(0)
})

it('moved while its links are being mended, no old file comes back', async () => {
  const read = vault.fs.read.bind(vault.fs)
  let second: Promise<{ mended: Promise<unknown> }> | null = null
  vault.fs.read = async (path) => {
    const text = await read(path)
    if (path === 'mid/inside.md' && !second) await (second = moveWithLinksOrch('mid', 'x/y/new', async () => relocate('mid', 'x/y/new')))
    return text
  }
  await (await moveWithLinksOrch('old', 'mid', async () => relocate('old', 'mid'))).mended
  await (await second!).mended
  expect(files()).toEqual(MOVED)
})

it('ended before the file moved, or put back by hand: nothing is changed', async () => {
  void moveWithLinksOrch('old', 'new', never)
  await vi.waitFor(async () => expect(await unfinishedMovesBlock()).toHaveLength(1))
  await restart()
  expect(files()).toEqual(START)
  expect(await leftWrittenDown()).toBe(0)
  expect(told).toEqual([])
})

it('moved elsewhere by another app since, it says so and changes nothing', async () => {
  await cutOffAtWrite(1, 'old', 'new')
  relocate('new', 'elsewhere')
  const before = files()
  await restart()
  expect(files()).toEqual(before)
  expect(told.join()).toContain('old became new')
  expect(await leftWrittenDown()).toBe(0)
})

it('a new file with the old name: which one a link means is not guessed', async () => {
  await cutOffAtWrite(1, 'old/plan.md', 'old/next.md')
  vault.files.set('old/plan.md', 'Another plan\n')
  const before = files()
  await restart()
  expect(files()).toEqual(before)
  expect(told).toHaveLength(1)
})

it('with the vault away it waits for the next start', async () => {
  await cutOffAtWrite(1, 'old', 'x/y/new')
  resetHeldMovesBlock()
  resetTabWriteTurnsBlock()
  const whole = files()
  vault = createMemoryVaultFsBlock({})
  vault.fs.list = async () => { throw new Error('The disk is not there') }
  setVaultFSInstance(vault.fs)
  await finishMovedLinksOrch()
  expect(await unfinishedMovesBlock()).toHaveLength(1)
  vault = createMemoryVaultFsBlock(whole)
  await restart()
  expect(files()).toEqual(MOVED)
})

it('a note that could not be written is tried again at the next start, and led to where the file went since', async () => {
  const write = vault.fs.write.bind(vault.fs)
  vault.fs.write = async (path, data) => { if (path === 'a.md') throw new Error('disk full'); return write(path, data) }
  await (await moveWithLinksOrch('old', 'mid', async () => relocate('old', 'mid'))).mended
  expect(told).toHaveLength(1)
  await (await moveWithLinksOrch('mid', 'x/y/new', async () => relocate('mid', 'x/y/new'))).mended
  expect(vault.files.get('a.md')).toBe(START['a.md'])
  expect((await unfinishedMovesBlock()).map(move => move.notes)).toEqual([['a.md'], []]) // the second stays, for the way on
  await restart()
  expect(files()).toEqual(MOVED)
  expect(await leftWrittenDown()).toBe(0)
  expect(told).toHaveLength(1) // said once, when it happened
})

it('what it still owed goes, without a word, when the file itself is gone', async () => {
  vault.fs.write = async () => { throw new Error('disk full') }
  await (await moveWithLinksOrch('old/plan.md', 'old/next.md', async () => relocate('old/plan.md', 'old/next.md'))).mended
  vault.files.delete('old/next.md')
  await restart()
  expect(await leftWrittenDown()).toBe(0)
  expect(told).toHaveLength(1)
})

it('a move another window is at is left to it', async () => {
  void moveWithLinksOrch('old', 'new', never)
  await vi.waitFor(async () => expect(await unfinishedMovesBlock()).toHaveLength(1))
  await finishMovedLinksOrch()
  expect(await unfinishedMovesBlock()).toHaveLength(1)
})

it('a move that is refused leaves nothing behind, and a full storage stops no move', async () => {
  await expect(moveWithLinksOrch('old', 'new', async () => { throw new Error('no room') })).rejects.toThrow('no room')
  expect(await leftWrittenDown()).toBe(0)
  const put = IDBObjectStore.prototype.put
  const full = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
    if (this.transaction.db.name === JOURNAL) throw new Error('full')
    return put.apply(this, args)
  })
  await (await moveWithLinksOrch('old', 'x/y/new', async () => relocate('old', 'x/y/new'))).mended
  full.mockRestore()
  expect(files()).toEqual(MOVED)
})

it('the move is written down before the file moves, with every note it touches', async () => {
  let known: unknown = null
  await (await moveWithLinksOrch('old', 'x/y/new', async () => { known = await unfinishedMovesBlock(); relocate('old', 'x/y/new') })).mended
  expect(known).toMatchObject([{ from: 'old', to: 'x/y/new', notes: ['a.md', 'b.md', 'old/inside.md'], isLate: false }])
})

it('nothing of it rests on localStorage, which reaches the disk up to half a minute late', async () => {
  const put = vi.spyOn(Storage.prototype, 'setItem')
  await cutOffAtWrite(2, 'old', 'x/y/new')
  expect(put).not.toHaveBeenCalled()
  put.mockRestore()
  localStorage.clear()
  await restart()
  expect(files()).toEqual(MOVED)
})

it('what an app from before left in localStorage is finished too', async () => {
  relocate('old', 'x/y/new')
  localStorage.setItem('thinkingspace:movedLinks:000001-a', JSON.stringify({ root: null, from: 'old', to: 'x/y/new', notes: ['a.md', 'b.md', 'old/inside.md'] }))
  localStorage.setItem('thinkingspace:movedLinks:000002-b', '{"root":')
  // Mended before the app ended: its text is another by now
  vault.files.set('x/y/new/inside.md', MOVED['x/y/new/inside.md'])
  localStorage.setItem('thinkingspace:movedLinksNote:000001-a:old/inside.md', 'the text before')
  await restart()
  expect(files()).toEqual(MOVED)
  expect(await leftWrittenDown()).toBe(0)
})

it('a canvas that could not be read is owed like a note, and shows the new name at the next start', async () => {
  const canvas = (file: string) => `{"nodes":[{"id":"1","type":"file","file":"${file}"}]}`
  vault.files.set('Board.canvas', canvas('old/plan.md'))
  await replaceVaultAssetIndex([{ path: 'Board.canvas', size: 1, mtime: 1 }])
  const read = vault.fs.read.bind(vault.fs)
  vault.fs.read = async path => { if (path === 'Board.canvas') throw new Error('not just now'); return read(path) }
  await (await moveWithLinksOrch('old/plan.md', 'old/idea.md', async () => relocate('old/plan.md', 'old/idea.md'))).mended
  expect(vault.files.get('a.md')).toBe('See [[old/idea]]\n')
  expect(told.join()).toMatch(/Board\.canvas/)
  expect((await unfinishedMovesBlock()).map(move => move.notes)).toEqual([['Board.canvas']])
  await restart()
  expect(vault.files.get('Board.canvas')).toBe(canvas('old/idea.md'))
  expect(await leftWrittenDown()).toBe(0)
})
