import { execFile, execFileSync } from 'child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { claudeSessionFilesLeftBlock, memoryOfTreeBlock } from '../electron/src/lego_blocks/claudeSessionLeftoversBlock'
import { createClaudeSessionTabsBlock } from '../electron/src/lego_blocks/claudeSessionTabsBlock'

// What closing an idle session would leave behind, in real repositories made up here.

let root: string
const run = (folder: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-C', folder, ...args], { stdio: 'pipe' }).toString()
const git = (folder: string, args: string[]) => new Promise<string>((resolve, reject) => {
  execFile('git', ['-C', folder, ...args], { env: { ...process.env, LC_ALL: 'C' } }, (error, out, said) => (error ? reject(new Error(said)) : resolve(out)))
})
const left = (folder: string, startedBy: string | null = null) => claudeSessionFilesLeftBlock(folder, startedBy, git)
const make = (name: string) => { const at = join(root, name); mkdirSync(at, { recursive: true }); run(at, 'init', '-q', '-b', 'main'); run(at, 'commit', '-q', '--allow-empty', '-m', 'start'); return at }

beforeEach(() => { root = realpathSync(mkdtempSync(join(tmpdir(), 'leftovers-'))) })
afterEach(() => rmSync(root, { recursive: true, force: true }))

it('counts files not committed, and commits neither on main nor with the coordinator', async () => {
  const code = make('code')
  expect(await left(code)).toEqual({ unsavedFiles: 0, unmergedCommits: 0 })
  run(code, 'checkout', '-q', '-b', 'w-one')
  run(code, 'commit', '-q', '--allow-empty', '-m', 'work')
  writeFileSync(join(code, 'a'), ''); writeFileSync(join(code, 'b'), '')
  expect(await left(code, 'boss')).toEqual({ unsavedFiles: 2, unmergedCommits: 1 })
  run(code, 'branch', 'boss')
  expect(await left(code)).toMatchObject({ unmergedCommits: 1 })
  expect(await left(code, 'boss')).toMatchObject({ unmergedCommits: 0 })
  // Its own branch says nothing about where the work went.
  expect(await left(code, 'w-one')).toMatchObject({ unmergedCommits: 1 })
})

it('has nothing to say against a worktree deleted after the merge, and does not know of a disk that is not there', async () => {
  const code = make('code')
  expect(await left(join(code, '.claude/worktrees/w-gone/frontend'))).toEqual({ unsavedFiles: 0, unmergedCommits: 0 })
  expect(await left(join(root, 'no-disk/code'))).toEqual({ unsavedFiles: null, unmergedCommits: null })
})

it('looks into a repository inside that the outer one ignores', async () => {
  const code = make('code')
  writeFileSync(join(code, '.gitignore'), 'private/\n')
  run(code, 'add', '.'); run(code, 'commit', '-q', '-m', 'ignore')
  const inner = make('code/private')
  writeFileSync(join(inner, 'note'), '')
  expect(await left(code)).toEqual({ unsavedFiles: 1, unmergedCommits: 0 })
})

it('has nothing to say outside a repository, and does not take not knowing for nothing', async () => {
  expect(await left(root)).toEqual({ unsavedFiles: 0, unmergedCommits: 0 })
  expect(await left(join(root, 'gone'))).toEqual({ unsavedFiles: null, unmergedCommits: null })
  const code = make('code')
  run(code, 'branch', '-m', 'trunk')
  expect(await left(code)).toEqual({ unsavedFiles: 0, unmergedCommits: null })
})

it('adds up the memory of a session and all it started', () => {
  expect(memoryOfTreeBlock('  10     1 102400\n  11    10  51200\n  12    11  51200\n  13     1 999999\n', 10)).toBe(200)
  expect(memoryOfTreeBlock('', 10)).toBeNull()
})

it('looks at the idle ones only, and knows who started them from their first words', async () => {
  const code = make('code')
  run(code, 'checkout', '-q', '-b', 'w-one'); run(code, 'commit', '-q', '--allow-empty', '-m', 'work'); run(code, 'branch', 'boss')
  const ids = ['a', 'b', 'c'].map(letter => `${letter.repeat(8)}-1111-4111-8111-111111111111`)
  mkdirSync(join(root, 'sessions')); mkdirSync(join(root, 'projects/x'), { recursive: true })
  for (const [at, status] of (['idle', 'busy', 'shell'] as const).entries()) {
    writeFileSync(join(root, 'sessions', `${10 + at}.json`), JSON.stringify({ pid: 10 + at, sessionId: ids[at], cwd: code, name: 'w-one', kind: 'interactive', status }))
  }
  writeFileSync(join(root, 'projects/x', `${ids[0]}.jsonl`), JSON.stringify({ type: 'user', message: { content: '[spawned-by: boss via sessions.sh]\nRead the brief.' } }))
  const tabs = createClaudeSessionTabsBlock({
    sessionsDir: join(root, 'sessions'), transcriptsDir: () => join(root, 'projects'), launchDir: join(root, 'launch'), isAlive: () => true,
    run: async () => '10 1 1024\n12 1 2048\n', git, limitStopIn: async () => null,
  })
  expect(await tabs.leftovers()).toEqual({ ok: true, value: {
    [ids[0]]: { unsavedFiles: 0, unmergedCommits: 0, isRunning: false, memoryMb: 1 },
    [ids[2]]: { unsavedFiles: 0, unmergedCommits: 1, isRunning: true, memoryMb: 2 },
  } })
})
