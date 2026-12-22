import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExampleFileBlock, ExampleTabBlock } from '@/services/lego_blocks/units/exampleTabBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

// @vitest-environment jsdom
// Trying an example and taking it away. What matters most is what is NOT deleted.

const vault = vi.hoisted(() => ({ current: null as ReturnType<typeof import('./helpers/memoryVaultFsBlock')['createMemoryVaultFsBlock']> | null }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', async importOriginal => ({ ...await importOriginal<object>(), getVaultFS: () => vault.current!.fs, isCapacitorNative: () => false }))

const { shownExampleTabsBlock } = await import('@/services/lego_blocks/units/exampleTabsShownBlock')
const { deleteExampleFilesOrch, EXAMPLE_LIST_NAME_ORCH, readExampleFilesOrch, removeExampleTabOrch, tryExampleTabOrch, writeExampleFilesOrch } = await import('@/services/orchestrators/exampleTabsOrch')

const FILES: ExampleFileBlock[] = [
  { path: 'plants/fern.md', fields: { title: 'Fern: a "big" one', every: 7, tags: ['a', 'b'], none: null }, body: 'Likes shade.' },
  { path: 'log.csv', columns: ['day', 'note'], rows: [['2026-01-01', 'one, two'], ['2026-01-02', null]] },
  { path: 'papers/a.pdf', bytes: new Uint8Array([37, 80, 68, 70, 0, 255]) },
]
const example = (files = FILES): ExampleTabBlock => ({ who: 'x', folder: 'Examples/Plants', files: async () => ({ default: () => files }) })
const paths = () => [...vault.current!.files.keys()].sort()

beforeEach(() => { vault.current = createMemoryVaultFsBlock({ 'notes/mine.md': 'mine' }) })

describe('an example tab', () => {
  it('is written into its own folder and taken away again, leaving the vault as it was', async () => {
    expect(await writeExampleFilesOrch(example(), '2026-12-22')).toEqual({ written: 3, kept: 0 })
    expect(paths()).toEqual(['Examples/Plants/example-files.json', 'Examples/Plants/log.csv', 'Examples/Plants/papers/a.pdf', 'Examples/Plants/plants/fern.md', 'notes/mine.md'])
    expect(vault.current!.files.get('Examples/Plants/plants/fern.md')).toBe('---\ntitle: "Fern: a \\"big\\" one"\nevery: 7\ntags: ["a","b"]\n---\nLikes shade.\n')
    expect(vault.current!.files.get('Examples/Plants/log.csv')).toBe('id,day,note\nrow-1,2026-01-01,"one, two"\nrow-2,2026-01-02,\n')
    expect((await readExampleFilesOrch(example())).untouched).toHaveLength(3)
    expect(await deleteExampleFilesOrch(example())).toEqual({ deleted: 3, kept: [] })
    expect(paths()).toEqual(['notes/mine.md'])
  })

  it('keeps a file the person changed, and one they added', async () => {
    await writeExampleFilesOrch(example(), '2026-12-22')
    await vault.current!.fs.write('Examples/Plants/plants/fern.md', 'my own words')
    await vault.current!.fs.write('Examples/Plants/plants/cactus.md', 'mine too')
    expect((await readExampleFilesOrch(example())).changed).toEqual(['Examples/Plants/plants/fern.md'])
    expect(await deleteExampleFilesOrch(example())).toEqual({ deleted: 2, kept: ['Examples/Plants/plants/fern.md'] })
    expect(paths()).toEqual(['Examples/Plants/plants/cactus.md', 'Examples/Plants/plants/fern.md', 'notes/mine.md'])
  })

  it('writes over nothing when tried again', async () => {
    await writeExampleFilesOrch(example(), '2026-12-22')
    await vault.current!.fs.write('Examples/Plants/log.csv', 'id\nmine')
    await vault.current!.fs.delete('Examples/Plants/papers/a.pdf')
    expect(await writeExampleFilesOrch(example(), '2026-12-23')).toEqual({ written: 1, kept: 2 })
    expect(vault.current!.files.get('Examples/Plants/log.csv')).toBe('id\nmine')
    expect((await deleteExampleFilesOrch(example())).kept).toEqual(['Examples/Plants/log.csv'])
  })

  it('never claims a file that was there before it', async () => {
    await vault.current!.fs.write('Examples/Plants/log.csv', 'id,day,note\nmine')
    await writeExampleFilesOrch(example(), '2026-12-22')
    await deleteExampleFilesOrch(example())
    expect(vault.current!.files.get('Examples/Plants/log.csv')).toBe('id,day,note\nmine')
  })

  it('never reaches outside its folder, whatever its files or its list say', async () => {
    for (const path of ['../../notes/mine.md', '/etc/x', 'a/../../../notes/x', '.hidden', EXAMPLE_LIST_NAME_ORCH]) {
      await expect(writeExampleFilesOrch(example([{ path, fields: {} }]), '2026-12-22'), path).rejects.toThrow()
    }
    const print = '5b0a3f0e'
    await vault.current!.fs.write(`Examples/Plants/${EXAMPLE_LIST_NAME_ORCH}`, JSON.stringify({ 'notes/mine.md': print, 'Examples/Plants/../../notes/mine.md': print }))
    expect(await deleteExampleFilesOrch(example())).toEqual({ deleted: 0, kept: [] })
    expect(vault.current!.files.has('notes/mine.md')).toBe(true)
  })
})

// The files each example really ships with: every note and log must be one its own tab can read.
const root = join(__dirname, '../src/personal_extension/example-tabs')
describe.each(readdirSync(root).filter(name => statSync(join(root, name)).isDirectory()))('the files of %s', (name) => {
  it('go in, are read, and come out', async () => {
    const tab = (await import(`../src/personal_extension/example-tabs/${name}/tab.tsx`)).default as { example?: ExampleTabBlock; dataFolders?: Array<{ path: string }> }
    expect(tab.example).toBeDefined()
    expect(tab.dataFolders?.some(folder => folder.path === tab.example!.folder)).toBe(true)
    const { written } = await writeExampleFilesOrch(tab.example!, '2026-12-22')
    expect(written).toBeGreaterThan(5)
    const { deleted, kept } = await deleteExampleFilesOrch(tab.example!)
    expect([deleted, kept]).toEqual([written, []])
    expect(paths()).toEqual(['notes/mine.md'])
  })
})

describe('Try it, and Remove', () => {
  beforeEach(() => { localStorage.clear() })

  it('puts the tab on the rail with its files, and leaves nothing of either behind', async () => {
    const before = paths()
    expect(shownExampleTabsBlock()).toEqual([])
    await tryExampleTabOrch('example-plants', example())
    expect(shownExampleTabsBlock()).toEqual(['example-plants'])
    expect(paths().length).toBe(before.length + 4)
    expect(await removeExampleTabOrch('example-plants', example(), true)).toEqual({ deleted: 3, kept: [] })
    expect(shownExampleTabsBlock()).toEqual([])
    expect(paths()).toEqual(before)
  })

  it('keeps what the person changed, and hands it back the next time they try it', async () => {
    await tryExampleTabOrch('example-plants', example())
    await vault.current!.fs.write('Examples/Plants/plants/fern.md', 'my own words')
    expect((await removeExampleTabOrch('example-plants', example(), true)).kept).toEqual(['Examples/Plants/plants/fern.md'])
    await tryExampleTabOrch('example-plants', example())
    expect(vault.current!.files.get('Examples/Plants/plants/fern.md')).toBe('my own words')
    expect(vault.current!.files.has('Examples/Plants/log.csv')).toBe(true)
  })

  it('deletes no file when the person chose to keep them', async () => {
    await tryExampleTabOrch('example-plants', example())
    const all = paths()
    await removeExampleTabOrch('example-plants', example(), false)
    expect(paths()).toEqual(all)
    expect(shownExampleTabsBlock()).toEqual([])
  })

  it('does not put a tab on the rail when its files could not be written', async () => {
    await expect(tryExampleTabOrch('example-plants', example([{ path: '../outside.md', fields: {} }]))).rejects.toThrow()
    expect(shownExampleTabsBlock()).toEqual([])
  })
})
