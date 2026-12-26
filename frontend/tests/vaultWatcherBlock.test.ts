import { execFileSync } from 'node:child_process'
import { EventEmitter } from 'node:events'
import fs, { mkdirSync, mkdtempSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { dropFolderAttributeEventsBlock, startVaultWatcherBlock, stopAllVaultWatcherBlocks } from '../electron/src/lego_blocks/vaultWatcherBlock'
import { watchWholeFolderBlock } from '../electron/src/lego_blocks/wholeFolderWatchBlock'

// The real watcher on a real folder. Only macOS tells of a folder's own attributes,
// which iCloud changes on every folder above a file it has uploaded.
// `whole` is what Windows gets: one watch over the vault. It says the same things.
describe.runIf(process.platform === 'darwin').each([{ how: 'the vault watcher', isWatchedWhole: false }, { how: 'the whole-vault watch', isWatchedWhole: true }])('$how', ({ isWatchedWhole }) => {
  let place = ''
  let vault = ''
  const told: string[] = []
  const write = (file: string, text = `# ${file}\n`) => { mkdirSync(dirname(join(place, file)), { recursive: true }); writeFileSync(join(place, file), text) }
  const move = (from: string, to: string) => renameSync(join(place, from), join(place, to))
  const touch = (...folders: string[]) => { for (const folder of folders) execFileSync('/usr/bin/xattr', ['-w', 'made.up', String(Math.random()), join(vault, folder)]) }
  const hears = (...lines: string[]) => vi.waitFor(() => expect(told).toEqual(expect.arrayContaining(lines)), { timeout: 15_000 })

  beforeAll(async () => {
    place = realpathSync(mkdtempSync(join(tmpdir(), 'watch-')))
    vault = join(place, 'vault')
    for (const file of ['vault/garden/plants/fern.md', 'vault/swap/before.md', 'vault/again/before.md', 'vault/plan/a.md', 'shed/tools/spade.md', 'other/after.md', 'code/readme.md', 'code/deep/note.md']) write(file)
    symlinkSync(join(place, 'code'), join(vault, 'linked'))
    startVaultWatcherBlock(vault, { isWatchedWhole, onEvent: (root, { kind, path }) => told.push(`${kind} ${path.slice(root.length + 1)}`) })
    let turn = 0
    // Both are watched, each on its own: the vault, and the folder it links to
    await vi.waitFor(() => {
      write(`vault/ready-${turn}.md`)
      write(`code/ready-${turn++}.md`)
      for (const from of ['ready-', 'linked/ready-']) expect(told.some(line => line.startsWith(`add ${from}`))).toBe(true)
    }, { timeout: 20_000, interval: 500 })
  }, 40_000)
  beforeEach(() => { told.length = 0 })
  afterAll(() => { stopAllVaultWatcherBlocks(); rmSync(place, { recursive: true, force: true }) })

  it('takes folders that were only touched for no news, and tells of the file', async () => {
    let turn = 0
    // For some seconds after a folder is made, macOS says "made" of whatever happens to it: touched until that is over.
    await vi.waitFor(async () => {
      told.length = 0
      write('vault/garden/plants/fern.md', `# Fern ${turn}\n`)
      touch('garden/plants', 'garden', '', 'linked/deep')
      await hears('change garden/plants/fern.md')
      write(`vault/garden/plants/last-${turn}.md`)
      await hears(`add garden/plants/last-${turn++}.md`)
      expect(told.filter(line => line.includes('Dir'))).toEqual([])
      // Mostly over in 4 to 34 s, by macOS's own pace
    }, { timeout: 100_000, interval: 3000 })
  }, 120_000)

  it('tells of a new folder, and of files put in it later', async () => {
    write('vault/pond/frog.md')
    await hears('addDir pond', 'add pond/frog.md')
    write('vault/pond/deep/newt.md')
    await hears('addDir pond/deep', 'add pond/deep/newt.md')
  }, 40_000)

  it('tells of a folder moved in from outside with what is in it', async () => {
    move('shed', 'vault/shed')
    await hears('addDir shed', 'addDir shed/tools', 'add shed/tools/spade.md')
  }, 40_000)

  it('tells of a renamed folder under both names', async () => {
    move('vault/plan', 'vault/plans')
    await hears('unlinkDir plan', ...(isWatchedWhole ? [] : ['unlink plan/a.md']), 'addDir plans', 'add plans/a.md')
  }, 40_000)

  it('tells of a folder removed and made again under the same name', async () => {
    rmSync(join(vault, 'again'), { recursive: true })
    write('vault/again/after.md')
    await hears('unlink again/before.md', 'add again/after.md')
  }, 40_000)

  it('tells of a folder put in the place of another at once', async () => {
    move('vault/swap', 'gone')
    move('other', 'vault/swap')
    await hears('add swap/after.md')
  }, 40_000)

  it('tells of what happens in a linked folder', async () => {
    write('code/readme.md', '# Changed\n')
    write('code/fresh/new.md')
    await hears('change linked/readme.md', 'addDir linked/fresh', 'add linked/fresh/new.md')
  }, 40_000)
})

// macOS cannot be made to lose events in a test, so here its word for it is made up.
it('reads a folder again when macOS says it lost events under it', () => {
  const handleEvent = vi.fn()
  const watcher = { _fsEventsHandler: { handleEvent }, _getWatchedDir: () => ({ has: () => true }) }
  dropFolderAttributeEventsBlock(watcher as never)
  const tell = (flags: number) => (watcher._fsEventsHandler.handleEvent as (...all: unknown[]) => void)('add', 'v/garden', 'v/garden', 'v', 'v', {}, 'garden', { event: 'unknown', type: 'directory', flags }, {})
  tell(0x28000)
  expect(handleEvent).not.toHaveBeenCalled()
  tell(0x1)
  expect(handleEvent).toHaveBeenCalledTimes(1)
})

// Windows itself is not here, so what only it does is made up: a path at a time, and events it dropped.
describe('the whole-vault watch as Windows feeds it', () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'whole-')))
  afterAll(() => rmSync(root, { recursive: true, force: true }))
  const begin = () => {
    let happens: (event: string, name: string | null) => void = () => undefined
    const watch = vi.spyOn(fs, 'watch').mockImplementation(((_: unknown, __: unknown, heard: typeof happens) => { happens = heard; return Object.assign(new EventEmitter(), { close: () => undefined }) }) as never)
    syncBuiltinESMExports() // the code under test has `fs` as a module of names
    const told: string[] = []
    const watcher = watchWholeFolderBlock(root, { isLeftOut: path => path.includes('node_modules'), tell: (kind, path) => told.push(`${kind} ${path.slice(root.length + 1)}`) })
    return { told, watch, happens: (event: string, name: string | null) => happens(event, name), end: () => { watcher.close(); watch.mockRestore(); syncBuiltinESMExports() } }
  }

  it('opens one watch, however many folders there are', async () => {
    for (let i = 0; i < 60; i++) mkdirSync(join(root, `many/${i}/deep`), { recursive: true })
    const { watch, end } = begin()
    await new Promise(done => setTimeout(done, 200)) // only to show that no other is opened
    expect(watch).toHaveBeenCalledTimes(1)
    end()
  })

  it('tells a file once, however often it is named, and nothing of a folder left out', async () => {
    const { told, happens, end } = begin()
    writeFileSync(join(root, 'note.md'), 'a')
    mkdirSync(join(root, 'node_modules'), { recursive: true })
    for (let i = 0; i < 20; i++) happens('change', 'note.md')
    happens('rename', 'node_modules')
    await vi.waitFor(() => expect(told).toEqual(['change note.md']))
    end()
  })

  it('says the vault itself changed when events were dropped, or too many wait', async () => {
    const { told, happens, end } = begin()
    happens('change', null)
    expect(told).toEqual(['addDir '])
    for (let i = 0; i < 2001; i++) happens('rename', `new-${i}.md`)
    expect(told).toEqual(['addDir ', 'addDir '])
    end()
  })
})
