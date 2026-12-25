// @vitest-environment jsdom
// "Auto-commit and push" with the real git and main's own git bridge, on folders made up here with a remote on this disk.
import { execFileSync } from 'child_process'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { changeAutoCommitBlock, readAutoCommitBlock } from '@/services/lego_blocks/integrations/autoCommitStateBlock'
import { ElectronVaultFS } from '@/services/lego_blocks/integrations/electronVaultFsBlock'
import { autoCommitOrch, keepOffGithubOrch, sendAnywayOrch, startAutoCommitOrch } from '@/services/orchestrators/autoCommitOrch'
import { runVaultGitBlock } from '../electron/src/lego_blocks/vaultGitBlock'

const held = vi.hoisted(() => ({ vault: null as unknown, ask: vi.fn() }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', async original => ({ ...await original<object>(), getVaultFS: () => held.vault }))
vi.mock('@/services/orchestrators/intelligenceOrch', () => ({ runContract: held.ask }))

let top: string
let vault: string
let remote: string
let vaultFs: ElectronVaultFS
let commands: string[]
const at = (name: string) => path.join(vault, name)
const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf-8', stdio: 'pipe' }).trim()
/** Saved ten minutes ago, unless told otherwise. */
const put = (name: string, text = 'words\n', minutesAgo = 10) => {
  fs.mkdirSync(path.dirname(at(name)), { recursive: true })
  fs.writeFileSync(at(name), text)
  const when = new Date(Date.now() - minutesAgo * 60_000)
  fs.utimesSync(at(name), when, when)
}
const sent = () => git(remote, 'ls-tree', '-r', '--name-only', 'main').split('\n')
const messages = () => git(remote, 'log', '--format=%s', 'main').split('\n')
const state = () => readAutoCommitBlock(vault)
const run = () => autoCommitOrch(vault, vaultFs)

beforeEach(() => {
  top = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'auto-commit-')))
  vault = path.join(top, 'vault')
  remote = path.join(top, 'remote.git')
  const config = path.join(top, 'gitconfig')
  fs.writeFileSync(config, '[user]\n name = Sam\n email = sam@example.com\n[init]\n defaultBranch = main\n[commit]\n gpgsign = false\n')
  vi.stubEnv('GIT_CONFIG_GLOBAL', config)
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1')
  fs.mkdirSync(vault)
  git(top, 'init', '--bare', remote)
  git(vault, 'init')
  git(vault, 'remote', 'add', 'origin', remote)
  put('one.md')
  git(vault, 'add', '-A')
  git(vault, 'commit', '-m', 'first')
  git(vault, 'push', '-u', 'origin', 'main')
  commands = []
  const listed = (name: string) => fs.readdirSync(at(name), { withFileTypes: true }).filter(one => !one.name.startsWith('.'))
  Object.defineProperty(window, 'electronAPI', { configurable: true, value: {
    isElectron: true,
    git: (root: string, args: string[]) => { commands.push(args.join(' ')); return runVaultGitBlock(root, args) },
    read: async (_: string, name: string) => fs.readFileSync(at(name), 'utf-8'),
    write: async (_: string, name: string, text: string) => fs.writeFileSync(at(name), text),
    exists: async (_: string, name: string) => fs.existsSync(at(name)),
    stat: async (_: string, name: string) => {
      const stat = fs.statSync(at(name))
      return { size: stat.size, mtime: stat.mtimeMs / 1000, isDirectory: stat.isDirectory(), isLink: fs.lstatSync(at(name)).isSymbolicLink() }
    },
    // As main lists: nothing that starts with a dot
    list: async (_: string, name: string) => ({ files: listed(name).filter(one => !fs.statSync(at(`${name}/${one.name}`)).isDirectory()).map(one => one.name), folders: listed(name).filter(one => fs.statSync(at(`${name}/${one.name}`)).isDirectory()).map(one => one.name) }),
  } })
  vaultFs = new ElectronVaultFS(vault)
  held.vault = vaultFs
  held.ask.mockReset().mockResolvedValue({ ok: false })
  localStorage.clear()
  changeAutoCommitBlock(vault, { isOn: true })
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.useRealTimers()
  fs.rmSync(top, { recursive: true, force: true })
})

describe('a snapshot', () => {
  it('commits every change and pushes it, with plain words when there is no model', async () => {
    put('a note, "quoted" é.md')
    put('new/deep/two.md')
    fs.rmSync(at('one.md'))
    expect(await run()).toBeNull()
    expect(git(remote, '-c', 'core.quotepath=off', 'ls-tree', '-rz', '--name-only', 'main').split('\0').filter(Boolean)).toEqual(['a note, "quoted" é.md', 'new/deep/two.md'])
    expect(messages()[0]).toMatch(/^Snapshot, [A-Z][a-z]{2} \d+$/)
    expect(state()).toMatchObject({ problem: null, held: [] })
    expect(state().pushedAt).toBeGreaterThan(0)
  })

  it('uses the words of the model, which is given names and counts only', async () => {
    held.ask.mockResolvedValue({ ok: true, value: 'Garden notes' })
    put('garden.md', 'what is in the note')
    await run()
    expect(messages()[0]).toBe('Garden notes')
    expect(held.ask.mock.calls[0][1]).toEqual({ added: 1, changed: 0, removed: 0, paths: ['garden.md'] })
  })

  it('does not wait for a model that never answers', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    held.ask.mockReturnValue(new Promise(() => {}))
    put('garden.md')
    const done = run()
    await vi.waitFor(() => expect(held.ask).toHaveBeenCalled(), { interval: 5 })
    await vi.advanceTimersByTimeAsync(20_000)
    await done
    expect(messages()[0]).toMatch(/^Snapshot/)
  })

  it('waits while something was just saved, and does nothing until then', async () => {
    put('now.md', 'x', 2)
    const wait = await run()
    expect(wait).toBeGreaterThan(2.5 * 60_000)
    expect(wait).toBeLessThanOrEqual(3 * 60_000)
    put('now.md', 'x', 10)
    put('new/just.md', 'x', 0)
    expect(await run()).toBeGreaterThan(4 * 60_000)
    expect(commands.every(command => command.startsWith('status'))).toBe(true)
  })

  it('pushes what an earlier one could not, with nothing new to commit', async () => {
    put('two.md')
    git(vault, 'add', '-A')
    git(vault, 'commit', '-m', 'by hand')
    await run()
    expect(messages()[0]).toBe('by hand')
    expect(commands.some(command => command.startsWith('commit'))).toBe(false)
  })
})

describe('what stops it', () => {
  it('says once that somebody else pushed, and neither pulls nor forces', async () => {
    const other = path.join(top, 'other')
    git(top, 'clone', remote, other)
    fs.writeFileSync(path.join(other, 'theirs.md'), 'x')
    git(other, 'add', '-A')
    git(other, 'commit', '-m', 'theirs')
    git(other, 'push')
    put('mine.md')
    expect(await run()).toBeNull()
    expect(state().problem).toMatch(/newer commits/)
    expect(messages()[0]).toBe('theirs')
    expect(new Set(commands.map(command => command.split(' ')[0]))).toEqual(new Set(['status', 'rev-parse', 'add', 'commit', 'push']))
    expect(commands.filter(command => command.startsWith('push'))).toEqual(['push'])
  })

  it.each([
    ['a merge', () => fs.writeFileSync(at('.git/MERGE_HEAD'), 'x'), /merge or rebase/],
    ['a rebase', () => fs.mkdirSync(at('.git/rebase-merge')), /merge or rebase/],
    ['no branch', () => git(vault, 'checkout', '--detach'), /not on a branch/],
    ['a folder inside another repository', () => fs.renameSync(at('.git'), path.join(top, '.git')), /repository of its own/],
  ])('%s: nothing is run', async (_name, make, said) => {
    put('two.md')
    make()
    expect(await run()).toBeNull()
    expect(state().problem).toMatch(said)
    expect(commands).toEqual([])
  })

  it('waits for another git at work, and says so only when its lock was left behind', async () => {
    put('two.md')
    put('.git/index.lock', '', 0)
    expect(await run()).toBeGreaterThan(0)
    expect(state().problem).toBeNull()
    put('.git/index.lock', '', 120)
    expect(await run()).toBeNull()
    expect(state().problem).toMatch(/index\.lock/)
  })

  it('does not commit once it was turned off while the words were written', async () => {
    held.ask.mockImplementation(async () => { changeAutoCommitBlock(vault, { isOn: false }); return { ok: false } })
    put('two.md')
    await run()
    expect(commands.every(command => command.startsWith('status'))).toBe(true)
  })
})

describe('a new file that is large or may hold a key', () => {
  it('holds everything back and is named, also from inside a new folder', async () => {
    put('.env', 'KEY=1')
    put('new/.env.local', 'KEY=1')
    put('new/deep/server.pem', 'x')
    put('new/.env.example', 'KEY=')
    fs.writeFileSync(at('film.mov'), '')
    fs.truncateSync(at('film.mov'), 51 * 1024 * 1024)
    put('fine.md')
    expect(await run()).toBeNull()
    expect(state().held.map(one => `${one.why} ${one.path}`).sort()).toEqual(['large film.mov', 'secret .env', 'secret new/.env.local', 'secret new/deep/server.pem'])
    expect(commands.every(command => command.startsWith('status'))).toBe(true)
  })

  it('goes through without it after "Keep it off GitHub", which adds one line for that file only', async () => {
    fs.writeFileSync(at('.gitignore'), '# mine\nbuild/')
    put('new/odd [1]/.env', 'KEY=1')
    put('new/fine.md')
    await run()
    expect(fs.readFileSync(at('.gitignore'), 'utf-8')).toBe('# mine\nbuild/')
    await keepOffGithubOrch(vault, state().held[0], vaultFs)
    expect(fs.readFileSync(at('.gitignore'), 'utf-8')).toBe('# mine\nbuild/\n/new/odd \\[1\\]/.env\n')
    expect(state()).toMatchObject({ held: [], seenToAt: 0 })
    put('.gitignore', fs.readFileSync(at('.gitignore'), 'utf-8'))
    await run()
    expect(sent()).toEqual(['.gitignore', 'new/fine.md', 'one.md'])
  })

  it('goes through with it after "Send it anyway", and the next such file is asked about again', async () => {
    put('certs/public.pem')
    await run()
    sendAnywayOrch(vault, state().held[0])
    put('certs/other.pem')
    await run()
    expect(state().held.map(one => one.path)).toEqual(['certs/other.pem'])
    sendAnywayOrch(vault, state().held[0])
    await run()
    expect(sent()).toEqual(['certs/other.pem', 'certs/public.pem', 'one.md'])
  })

  it('is caught before the commit when its folder was hidden from the listing', async () => {
    put('new/.tool/id_ed25519', 'x')
    await run()
    expect(state().held).toMatchObject([{ path: 'new/.tool/id_ed25519', why: 'secret', isAdded: true }])
    expect(messages()).toEqual(['first'])
  })
})

describe('when', () => {
  it('sets one timer for the next time, catches up once, and leaves none when off', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: new Date(2026, 11, 25, 12, 30) })
    changeAutoCommitBlock(vault, { seenToAt: new Date(2026, 11, 25, 11).getTime() })
    const stop = startAutoCommitOrch(vault)
    await vi.advanceTimersByTimeAsync(0)
    await vi.waitFor(() => expect(state().seenToAt).toBe(new Date(2026, 11, 25, 12, 30).getTime()), { interval: 5 })
    await vi.waitFor(() => expect(vi.getTimerCount()).toBe(1), { interval: 5 })
    const pushes = () => commands.filter(command => command === 'push').length
    expect(pushes()).toBe(1)
    window.dispatchEvent(new Event('focus'))
    await vi.advanceTimersByTimeAsync(10 * 3_600_000)
    expect(pushes()).toBe(1)
    await vi.advanceTimersByTimeAsync(31 * 60_000)
    await vi.waitFor(() => expect(pushes()).toBe(2), { interval: 5 })
    await vi.waitFor(() => expect(vi.getTimerCount()).toBe(1), { interval: 5 })
    changeAutoCommitBlock(vault, { isOn: false })
    await vi.advanceTimersByTimeAsync(0) // jsdom tells of a change to localStorage through a timer of its own
    expect(vi.getTimerCount()).toBe(0)
    stop()
  })
})
