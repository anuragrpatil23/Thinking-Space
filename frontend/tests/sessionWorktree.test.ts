import { execFileSync } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { createSessionsTools } from '../scripts/agent/sessionsCommand'
import { claudeSessionFilesLeftBlock } from '../electron/src/lego_blocks/claudeSessionLeftoversBlock'

// `thinkspc sessions new ... --worktree`, with real git in a made-up project that holds a private repository.
let root: string
const git = (at: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=Ada', '-c', 'user.email=ada@example.org', '-C', at, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
const project = () => join(root, 'garden')
const inside = () => join(project(), 'app/private')
const treeOf = (name: string) => join(project(), '.claude/worktrees', name)
beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'session-worktree-')))
  for (const name of ['home/.claude', 'garden/app/node_modules/seeds', 'garden/app/private']) mkdirSync(join(root, name), { recursive: true })
  writeFileSync(join(root, 'brief.md'), 'Do it.')
  writeFileSync(join(project(), '.gitignore'), 'node_modules/\napp/private/\n')
  writeFileSync(join(project(), 'app/beds.txt'), 'one')
  writeFileSync(join(inside(), 'diary.txt'), 'mine')
  for (const at of [project(), inside()]) { git(at, 'init', '-q', '-b', 'main'); git(at, 'add', '-A'); git(at, 'commit', '-qm', 'first') }
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

let opened: string[]
const start = async (input: Record<string, string>, iterm: () => string = () => '70') => {
  opened = []
  const tools = createSessionsTools(root, {
    home: join(root, 'home'), env: { THINKSPC_CALLER_CWD: root }, pause: async () => undefined,
    run: async (_program, args) => { opened.push(readFileSync(args[1].split(' ').pop()!, 'utf8')); return iterm() },
  })
  return tools['sessions.new']({ name: 'w-beds', folder: 'garden', brief: 'brief.md', ...input })
}

it('works in the folder itself unless it is asked for a copy', async () => {
  expect((await start({})).lines.map(({ text }) => text)).toEqual([`started w-beds in ${project()} on claude-opus-5-6`])
  expect(existsSync(join(project(), '.claude'))).toBe(false)
})

it.skipIf(process.platform !== 'darwin')('makes a copy with the repository inside it and the packages linked, and starts there with nothing unsaved', async () => {
  writeFileSync(join(project(), 'app/beds.txt'), 'two')
  const { lines, exitCode } = await start({ worktree: 'true', folder: 'garden/app' })
  const tree = treeOf('w-beds')
  expect(exitCode).toBe(0)
  expect(lines.map(({ text }) => text)).toEqual([
    expect.stringMatching(new RegExp(`^made ${tree} on branch w-beds, from main at \\w+$`)),
    `  not in it: 1 file not committed in ${project()}`,
    expect.stringMatching(/^ {2}with app\/private, from main at \w+$/),
    `  node_modules is a link, shared with ${project()}: install nothing in it`,
    `started w-beds in ${tree}/app on claude-opus-5-6`,
  ])
  expect(opened[0]).toContain(`cd '${tree}/app'`)
  expect(readFileSync(join(tree, 'app/beds.txt'), 'utf8')).toBe('one')
  expect([git(tree, 'branch', '--show-current'), git(join(tree, 'app/private'), 'branch', '--show-current')]).toEqual(['w-beds', 'w-beds'])
  expect(lstatSync(join(tree, 'app/node_modules')).isSymbolicLink()).toBe(true)
  expect(existsSync(join(tree, 'app/node_modules/seeds'))).toBe(true)
  // Neither the link nor the worktree stands as something not committed.
  expect([git(tree, 'status', '--porcelain'), git(project(), 'status', '--porcelain')]).toEqual(['', 'M app/beds.txt'])
})

it('starts from what a worktree has checked out, lies beside it, and is not counted as its files', async () => {
  await start({ worktree: 'true' })
  writeFileSync(join(treeOf('w-beds'), 'app/new.txt'), 'x'); git(treeOf('w-beds'), 'add', '-A'); git(treeOf('w-beds'), 'commit', '-qm', 'second')
  await start({ worktree: 'true', name: 'w-paths', folder: treeOf('w-beds') })
  expect(existsSync(join(treeOf('w-paths'), 'app/new.txt'))).toBe(true)
  expect(readFileSync(join(treeOf('w-paths'), 'app/private/diary.txt'), 'utf8')).toBe('mine')
  expect(existsSync(join(treeOf('w-paths'), 'app/node_modules/seeds'))).toBe(true)
  writeFileSync(join(treeOf('w-paths'), 'app/unsaved.txt'), 'x')
  expect((await claudeSessionFilesLeftBlock(project(), null, async (at, args) => git(at, ...args))).unsavedFiles).toBe(0)
})

it('says what stands in the way, and leaves nothing behind', async () => {
  const wrong = async (input: Record<string, string>) => { const { lines, exitCode } = await start({ worktree: 'true', ...input }); expect([exitCode, opened]).toEqual([1, []]); return lines.map(({ text }) => text).join('\n') }
  expect(await wrong({ folder: 'home' })).toMatch(/^no git repository in /)
  expect(await wrong({ name: '../out' })).toMatch(/cannot be the name/)
  expect(await wrong({ brief: 'gone.md' })).toBe('no brief gone.md')
  git(inside(), 'branch', 'w-beds')
  expect(await wrong({})).toBe(`a branch w-beds is already in ${inside()}; take another name`)
  git(inside(), 'branch', '-D', 'w-beds')
  // Something stands where the private one belongs: the copy already made goes again, with its branch.
  mkdirSync(join(root, 'other')); git(join(root, 'other'), 'init', '-q', '-b', 'main')
  rmSync(inside(), { recursive: true }); execFileSync('mv', [join(root, 'other'), inside()])
  await wrong({})
  expect([existsSync(treeOf('w-beds')), git(project(), 'branch', '--list', 'w-beds')]).toEqual([false, ''])
})

it('keeps the folder when the tab does not open, and says how to go on', async () => {
  const { lines, exitCode } = await start({ worktree: 'true' }, () => { throw new Error('no answer') })
  expect(exitCode).toBe(1)
  expect(lines.map(({ text }) => text).join('\n')).toContain(`thinkspc sessions new w-beds ${treeOf('w-beds')}`)
  expect(existsSync(treeOf('w-beds'))).toBe(true)
})
