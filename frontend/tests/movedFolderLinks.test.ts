// @vitest-environment jsdom
// The links in the notes themselves after a move (docs/contracts/DURABILITY.md): every note that
// can be written follows, and the person hears of the ones that could not.
import 'fake-indexeddb/auto'
import { beforeEach, expect, it, vi } from 'vitest'

import { bulkUpsertLinks, clearAllLinks, replaceVaultAssetIndex, replaceVaultFileIndex } from '@/services/lego_blocks/integrations/dbBlock'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { extractLinksFromContentBlock } from '@/services/lego_blocks/units/linkIndexBlock'
import { rewriteMovedPathReferencesOrch } from '@/services/orchestrators/movedPathReferencesOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const told = vi.hoisted(() => [] as string[])
vi.mock('@/services/lego_blocks/units/debugLogBlock', async original => ({ ...await original<object>(), tellFailureBlock: (words: string) => { told.push(words) } }))
vi.mock('@/services/orchestrators/vaultSyncOrch', () => ({ syncSingleFile: async () => true }))

const LINK = 'See [[notes/old/plan]]\n'
let vault = createMemoryVaultFsBlock()
/** The folder notes/old is notes/new on the disk already, as it is when this runs. */
beforeEach(async () => {
  told.length = 0
  vault = createMemoryVaultFsBlock({ 'a.md': LINK, 'b.md': LINK, 'c.md': LINK, 'notes/new/plan.md': 'The plan\n', 'notes/new/inside.md': LINK })
  resetVaultFSInstance()
  setVaultFSInstance(vault.fs)
  await replaceVaultFileIndex([...vault.files.keys()].map(path => ({ path, size: 1, mtime: 1 })))
  await clearAllLinks()
  await bulkUpsertLinks(['a.md', 'b.md', 'c.md', 'notes/old/inside.md'].map(sourceFilePath => ({ sourceFilePath, targetFilePath: 'notes/old/plan.md', rawText: '[[notes/old/plan]]', linkType: 'wikilink' as const })))
})
const text = (path: string) => vault.files.get(path)

it('a note inside the moved folder follows too', async () => {
  await rewriteMovedPathReferencesOrch('notes/old', 'notes/new')
  expect(['a.md', 'b.md', 'c.md', 'notes/new/inside.md'].map(text)).toEqual(Array(4).fill('See [[notes/new/plan]]\n'))
  expect(told).toEqual([])
})

it('one that cannot be read or written stops no other, and is named', async () => {
  const { read, write } = vault.fs
  vault.fs.read = async path => { if (path === 'a.md') throw new Error('not just now'); return read.call(vault.fs, path) }
  vault.fs.write = async (path, data) => { if (path === 'b.md') throw new Error('disk full'); return write.call(vault.fs, path, data) }
  await rewriteMovedPathReferencesOrch('notes/old', 'notes/new').catch(() => undefined)
  expect(text('c.md')).toBe('See [[notes/new/plan]]\n')
  expect([text('a.md'), text('b.md')]).toEqual([LINK, LINK])
  expect(told.join()).toMatch(/a\.md.*b\.md/)
})

it('a note that moves alone still leads to what stayed where it was', async () => {
  const own = '---\nsource: ./plan.md\n---\n[p](plan.md#next) ![](../pics/a%20b.png) [[../c]] [top](/a.md) [w](https://a.b/plan.md) [none](nothing.md) [[plan]]\n'
  vault = createMemoryVaultFsBlock({ 'c.md': 'C\n', 'a.md': 'A\n', 'notes/plan.md': 'The plan\n', 'pics/a b.png': '', 'archive/2026/mine.md': own })
  setVaultFSInstance(vault.fs)
  await replaceVaultFileIndex(['c.md', 'a.md', 'notes/plan.md', 'notes/mine.md'].map(path => ({ path, size: 1, mtime: 1 })))
  await replaceVaultAssetIndex([{ path: 'pics/a b.png', size: 1, mtime: 1 }])
  await clearAllLinks()
  await bulkUpsertLinks([{ sourceFilePath: 'notes/mine.md', targetFilePath: 'notes/plan.md', linkType: 'markdown', rawText: '' }])
  await rewriteMovedPathReferencesOrch('notes/mine.md', 'archive/2026/mine.md')
  expect(text('archive/2026/mine.md')).toBe('---\nsource: ../../notes/plan.md\n---\n[p](../../notes/plan.md#next) ![](../../pics/a%20b.png) [[../../c]] [top](/a.md) [w](https://a.b/plan.md) [none](nothing.md) [[plan]]\n')
})

it('a picture that gets another name keeps its place in the notes, however they name it', async () => {
  const words = '![[boat.png|200]] ![[pics/boat.png]] ![](pics/boat.png) [[boat]]\n'
  vault = createMemoryVaultFsBlock({ 'a.md': words, 'deep/b.md': '![[boat.png]]\n', 'boat.md': '', 'pics/ship.png': '' })
  setVaultFSInstance(vault.fs)
  const notes = ['a.md', 'deep/b.md', 'boat.md']
  await replaceVaultFileIndex(notes.map(path => ({ path, size: 1, mtime: 1 })))
  await replaceVaultAssetIndex([{ path: 'pics/boat.png', size: 1, mtime: 1 }])
  await clearAllLinks()
  // As a sync lists them
  await bulkUpsertLinks(['a.md', 'deep/b.md'].flatMap(path => extractLinksFromContentBlock(text(path)!, path, notes).map(link => ({ ...link, sourceFilePath: path }))))
  await rewriteMovedPathReferencesOrch('pics/boat.png', 'pics/ship.png')
  expect(text('a.md')).toBe('![[ship.png|200]] ![[pics/ship.png]] ![](pics/ship.png) [[boat]]\n')
  expect(text('deep/b.md')).toBe('![[ship.png]]\n')
})

it("Obsidian's canvas shows a renamed note still, and keeps the rest as it was written", async () => {
  const canvas = (file: string, link: string) => `{\n\t"nodes":[\n\t\t{"id":"1","type":"file","file":"${file}","x":0,"y":0},\n\t\t{"id":"2","type":"text","text":"\u00c9t\u00e9\\n[[${link}]] \\"so\\"","x":9}\n\t],\n\t"edges":[]\n}`
  vault.files.set('Board.canvas', canvas('notes/old/plan.md', 'notes/old/plan'))
  vault.files.set('Empty.canvas', '')
  await replaceVaultAssetIndex(['Board.canvas', 'Empty.canvas'].map(path => ({ path, size: 1, mtime: 1 })))
  await replaceVaultFileIndex(['a.md', 'notes/old/plan.md'].map(path => ({ path, size: 1, mtime: 1 })))
  await rewriteMovedPathReferencesOrch('notes/old', 'notes/new')
  expect(text('Board.canvas')).toBe(canvas('notes/new/plan.md', 'notes/new/plan'))
  expect(text('Empty.canvas')).toBe('')
  expect(told).toEqual([])
})

it("a note's card on Home follows it, and the other cards stay as they are", async () => {
  const board = '.thinking-space/home-canvas.json'
  const card = (id: string, filePath: string) => ({ id, type: 'note', x: 1, y: 2, w: 200, h: 200, locked: true, filePath })
  vault.files.set(board, JSON.stringify({ version: 1, tiles: [card('1', 'notes/old/plan.md'), card('2', 'a.md')] }))
  await rewriteMovedPathReferencesOrch('notes/old', 'notes/new')
  expect(JSON.parse(text(board)!).tiles).toEqual([card('1', 'notes/new/plan.md'), card('2', 'a.md')])
  expect(told).toEqual([])
})

it('a picture in the words of a canvas card follows its new name, and one canvas that cannot be read stops no other', async () => {
  const canvas = (name: string) => `{"nodes":[{"id":"1","type":"file","file":"pics/${name}"},{"id":"2","type":"text","text":"![[${name}]] ![[pics/${name}]]"}]}`
  vault = createMemoryVaultFsBlock({ 'A.canvas': canvas('boat.png'), 'B.canvas': canvas('boat.png'), 'pics/ship.png': '' })
  setVaultFSInstance(vault.fs)
  const { read } = vault.fs
  vault.fs.read = async path => { if (path === 'A.canvas') throw new Error('not just now'); return read.call(vault.fs, path) }
  await replaceVaultFileIndex([])
  await replaceVaultAssetIndex(['A.canvas', 'B.canvas', 'pics/boat.png'].map(path => ({ path, size: 1, mtime: 1 })))
  await clearAllLinks()
  await rewriteMovedPathReferencesOrch('pics/boat.png', 'pics/ship.png')
  expect(text('B.canvas')).toBe(canvas('ship.png'))
  expect(told.join()).toContain('A.canvas')
})
