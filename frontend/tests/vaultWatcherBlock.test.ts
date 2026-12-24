import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { dropFolderAttributeEventsBlock, startVaultWatcherBlock, stopAllVaultWatcherBlocks } from '../electron/src/lego_blocks/vaultWatcherBlock'

// The real watcher on a real folder. Only macOS tells of a folder's own attributes,
// which iCloud changes on every folder above a file it has uploaded.
describe.runIf(process.platform === 'darwin')('the vault watcher', () => {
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
    startVaultWatcherBlock(vault, { onEvent: (root, { kind, path }) => told.push(`${kind} ${path.slice(root.length + 1)}`) })
    let turn = 0
    await vi.waitFor(() => { write(`vault/ready-${turn++}.md`); expect(told.some(line => line.includes('ready-'))).toBe(true) }, { timeout: 20_000, interval: 500 })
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
    }, { timeout: 45_000, interval: 3000 })
  }, 60_000)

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
    await hears('unlinkDir plan', 'unlink plan/a.md', 'addDir plans', 'add plans/a.md')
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
