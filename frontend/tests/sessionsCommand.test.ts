import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { runSessionsCapabilityBlock, sessionsArgsBlock } from '@/services/lego_blocks/units/sessionsCapabilityBlock'
import { printLines } from '../scripts/agent/wordCommands'
import { createSessionsTools } from '../scripts/agent/sessionsTools'

// `thinkspc sessions` on stand-ins: a made-up home, processes that are only
// numbers, and an iTerm that writes down what it was asked. Sessions read what
// the command prints, so the words are tested as they are.

const BEGAN = 'Wed Dec 23 04:48:47 2026'
const id = (number: number) => `${String(number).padStart(8, '0')}-1111-4111-8111-111111111111`
let root: string
beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'sessions-command-')))
  for (const name of ['claude/sessions', 'claude/projects', 'code/deep', 'loose', 'profiles', 'records']) mkdirSync(join(root, name), { recursive: true })
  writeFileSync(join(root, 'brief.md'), 'Do it.')
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

interface SetUp { iterm?: () => string; began?: string; deaf?: number[]; unsaved?: string; env?: Record<string, string>; claudeDir?: string; psFails?: boolean; whileChecking?: () => void }
function setUp({ iterm = () => '', began = BEGAN, deaf = [], unsaved = '', env = {}, claudeDir = join(root, 'claude'), psFails = false, whileChecking }: SetUp = {}) {
  const running = new Set<number>()
  const did: string[] = []
  const opened: { line: string; args: string[] }[] = []
  const open = (pid: number, name: string, more: Record<string, unknown> = {}) => {
    running.add(pid)
    writeFileSync(join(root, 'claude/sessions', `${pid}.json`), JSON.stringify({
      pid, procStart: BEGAN, sessionId: id(pid), cwd: join(root, 'loose'), name, kind: 'interactive', status: 'idle', statusUpdatedAt: Date.now() - 60 * 60_000, ...more,
    }))
  }
  const run = async (program: string, args: string[], script = '') => {
    if (program !== '/usr/bin/osascript' && psFails) throw new Error('no answer')
    if (program === '/usr/bin/env') return [...running].map(pid => `${pid} ${began}`).join('\n')
    if (program === '/bin/ps') {
      if (args[1] === 'pid=,ppid=') return '5000 4000\n4000 150\n150 1\n'
      if (args[1] === 'pid=,ppid=,rss=') return [...running].map(pid => `${pid} 1 2048`).join('\n')
      const asked = args.includes('-p') ? args[args.length - 1].split(',').map(Number) : []
      return asked.filter(pid => running.has(pid)).map(pid => `${pid} ttys${pid} claude`).join('\n')
    }
    if (script.includes('write text')) { did.push(`type ${args.slice(1).join(' ')}`); return `typed into ✳ ${args[1]} (claude)` }
    if (script.includes('close session')) { did.push(`close ${args[1]}`); return iterm() || 'none' }
    const [, cmd, ...rest] = args
    opened.push({ line: readFileSync(cmd.split(' ').pop()!, 'utf8').split('\n').slice(1).join('\n').trim(), args: rest })
    return iterm() || String(70 + opened.length)
  }
  const tools = createSessionsTools({
    claudeDir, launchDir: join(root, 'launch'), profilesDir: join(root, 'profiles'), recordsDir: join(root, 'records'), callerDir: root, ownPid: 5000,
    env: { ITERM_SESSION_ID: 'w0t1p0:TAB-1', CLOSE_WAIT: '0.2', CLOSE_TAB_WAIT: '1', ...env }, pause: async () => undefined,
    projects: () => [{ key: 'my-app', name: 'My App', folders: [join(root, 'code')] }, { key: 'learn-ai', name: '', folders: [] }],
    isAlive: pid => running.has(pid),
    askToEnd: (pid, signal) => { did.push(`${signal} ${pid}`); if (!deaf.includes(pid)) running.delete(pid) },
    git: async (_folder, args) => {
      whileChecking?.()
      if (args[0] === 'rev-parse') return `${root}/loose\n`
      if (args[0] === 'status') return unsaved
      if (args[0] === 'for-each-ref') return 'refs/heads/main\n'
      return args[0] === 'rev-list' ? '0\n' : ''
    },
    run, runWithin: () => run,
  })
  return { tools, did, opened, open, running }
}
/** What a session reads: stdout, stderr and the exit code. */
const read = ({ lines, exitCode }: Awaited<ReturnType<ReturnType<typeof setUp>['tools']['sessions.done']>>) => ({
  out: lines.filter(({ isError }) => !isError).map(({ text }) => text), err: lines.filter(({ isError }) => isError).map(({ text }) => text), exitCode,
})
const START = 'CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=50 claude'

describe('starting a session', () => {
  it('gives it its name, model, mode, when it compacts, and its brief, whose first line says who started it', async () => {
    const { tools, opened } = setUp({ env: { SPAWNED_BY: 'boss' } })
    expect(read(await tools['sessions.new']({ name: 'w-one', folder: 'code', brief: 'brief.md' }))).toEqual({ out: [`started w-one in ${root}/code on claude-opus-5-6`], err: [], exitCode: 0 })
    // What the shell makes of it, with a claude that only repeats its words.
    const said = execFileSync('/bin/sh', ['-c', `claude() { echo "$CLAUDE_AUTOCOMPACT_PCT_OVERRIDE"; pwd; printf '<%s>' "$@"; }\n${opened[0].line}`], { encoding: 'utf8' })
    expect(said).toBe(`50\n${root}/code\n<-n><w-one><--model><claude-opus-5-6><--permission-mode><auto><[spawned-by: boss via sessions.sh]\nRead the brief at ${root}/brief.md and carry it out.>`)
    expect(opened[0].args).toEqual(['My App workers', 'title', 'My App workers', 'dock'])
  })

  it('says unknown when nobody says who starts it, and takes the model of the option before WORKER_MODEL', async () => {
    const { tools, opened } = setUp({ env: { WORKER_MODEL: 'sonnet' } })
    await tools['sessions.new']({ name: 'w-one', folder: 'code', brief: 'brief.md' })
    await tools['sessions.new']({ name: 'w-one', folder: 'code', model: 'haiku' })
    expect(opened[0].line).toContain("--model 'sonnet' --permission-mode auto '[spawned-by: unknown via sessions.sh]")
    expect(opened[1].line).toBe(`cd '${root}/code' && ${START} -n 'w-one' --model 'haiku' --permission-mode auto`)
  })

  it('opens in the window of its project, by its name and then its folder, or in the one asked for', async () => {
    const titles = async (name: string, folder: string, env = {}) => { const { tools, opened } = setUp({ env }); await tools['sessions.new']({ name, folder }); return opened[0].args.slice(1) }
    expect(await titles('w-learnai-x', 'code')).toEqual(['title', 'Learn AI workers', 'dock'])
    expect(await titles('w-x', 'code/deep')).toEqual(['title', 'My App workers', 'dock'])
    expect(await titles('w-x', 'loose')).toEqual(['title', 'Loose workers', 'dock'])
    expect(await titles('w-x', 'code', { WORKER_WINDOW: 'Mine' })).toEqual(['title', 'Mine', 'dock'])
    expect(await titles('w-x', 'code', { WORKER_WINDOW: 'here' })).toEqual(['here', 'TAB-1', 'dock'])
  })

  it('gives iTerm a profile that closes the tab and names the window, once', async () => {
    const { tools } = setUp()
    for (const name of ['w-one', 'w-two']) await tools['sessions.new']({ name, folder: 'code' })
    const files = readdirSync(join(root, 'profiles'))
    expect(files).toHaveLength(1)
    const [profile] = JSON.parse(readFileSync(join(root, 'profiles', files[0]), 'utf8')).Profiles
    expect(profile).toMatchObject({ Name: 'My App workers', 'Custom Window Title': 'My App workers', 'Close Sessions On End': true })
    expect(profile.Guid).toMatch(/^[0-9A-F]{8}(-[0-9A-F]{4}){3}-[0-9A-F]{12}$/)
  })

  it('says what is not there, and opens nothing', async () => {
    const { tools, opened } = setUp()
    expect(read(await tools['sessions.new']({ name: 'w-one', folder: 'gone' }))).toEqual({ out: [], err: ['no folder gone'], exitCode: 1 })
    expect(read(await tools['sessions.new']({ name: 'w-one', folder: 'code', brief: 'gone.md' }))).toEqual({ out: [], err: ['no brief gone.md'], exitCode: 1 })
    expect(read(await setUp({ claudeDir: join(root, 'none') }).tools['sessions.new']({ name: 'w-one', folder: 'code' })).err).toEqual(['Claude Code has not run on this Mac yet.'])
    expect(opened).toEqual([])
    const noIterm = setUp({ iterm: () => { throw new Error("Can't get application \"iTerm\"") } })
    expect(read(await noIterm.tools['sessions.new']({ name: 'w-one', folder: 'code' }))).toEqual({ out: [], err: ['iTerm is not installed on this Mac.'], exitCode: 1 })
  })
})

describe('typing', () => {
  it('types what it is given into the tab of that name, also where an answer is waited for', async () => {
    const { tools, did, open } = setUp()
    open(10, 'w-one', { status: 'waiting' })
    expect(read(await tools['sessions.type']({ name: 'w-one', text: 'y' }))).toEqual({ out: ['typed into ✳ w-one (claude)'], err: [], exitCode: 0 })
    await tools['sessions.compact']({ name: 'w-one' })
    expect(did).toEqual(['type w-one y', 'type w-one /compact'])
  })
})

describe('closing', () => {
  it('ends the named ones and closes their tabs, and no other', async () => {
    const { tools, did, running, open } = setUp()
    for (const [pid, name] of [[10, 'w-one'], [11, 'w-two'], [12, 'w-one-more']] as const) open(pid, name)
    expect(read(await tools['sessions.close']({ names: 'w-one\nw-two' }))).toEqual({ out: ['closed w-one', 'closed w-two'], err: [], exitCode: 0 })
    expect([...running]).toEqual([12])
    expect(did).toEqual(['SIGTERM 10', 'SIGTERM 11', 'close /dev/ttys10', 'close /dev/ttys11'])
  })

  it('refuses with the reason, closes the others, and closes it when told anyway', async () => {
    const { tools, running, open } = setUp()
    open(10, 'w-busy', { status: 'busy' })
    open(11, 'w-asks', { status: 'waiting' })
    open(12, 'w-runs', { status: 'shell' })
    open(13, 'w-odd', { status: 'new word' })
    open(14, 'w-one')
    open(15, 'w-back', { kind: 'bg' })
    const anyway = '; --anyway closes it all the same'
    expect(read(await tools['sessions.close']({ names: 'w-busy\nw-asks\nw-runs\nw-odd\nw-one\nw-back\nw-gone' }))).toEqual({
      out: ['closed w-one'],
      err: [
        `left open w-busy: it is at work${anyway}`, `left open w-asks: it waits for an answer${anyway}`, `left open w-runs: a command still runs${anyway}`, `left open w-odd: its state is not known (new word)${anyway}`,
        'left open w-back: it runs in the background, not in a tab', 'left open w-gone: no open session of that name',
      ],
      exitCode: 1,
    })
    await tools['sessions.close']({ names: 'w-busy', anyway: 'true' })
    expect([...running]).toEqual([11, 12, 13, 15])
  })

  it('leaves one with files not saved, and one that was given work meanwhile', async () => {
    const files = setUp({ unsaved: ' M a\0?? b\0' })
    files.open(10, 'w-one')
    expect(read(await files.tools['sessions.close']({ names: 'w-one' })).err).toEqual(['left open w-one: 2 files not saved; --anyway closes it all the same'])
    const meanwhile = setUp({ whileChecking: () => meanwhile.open(10, 'w-one', { status: 'busy' }) })
    meanwhile.open(10, 'w-one')
    expect(read(await meanwhile.tools['sessions.close']({ names: 'w-one' })).err).toEqual(['left open w-one: it changed while it was looked at'])
    expect([...files.did, ...meanwhile.did]).toEqual([])
  })

  it('never ends the one that asks, two of a name, or a program that was given the number, and nothing when ps does not answer', async () => {
    const { tools, did, open } = setUp()
    open(150, 'boss')
    open(11, 'w-two')
    open(12, 'w-two')
    expect(read(await tools['sessions.close']({ names: 'boss\nw-two', anyway: 'true' })).err).toEqual(['left open boss: this is the session you are asking from', 'left open w-two: 2 sessions of that name; close them by hand'])
    const other = setUp({ began: 'Wed Dec 23 09:00:00 2026' })
    other.open(10, 'w-one')
    expect(read(await other.tools['sessions.close']({ names: 'w-one', anyway: 'true' })).err).toEqual(['left open w-one: no open session of that name'])
    const silent = setUp({ psFails: true })
    silent.open(10, 'w-one')
    expect(read(await silent.tools['sessions.close']({ names: 'w-one', anyway: 'true' }))).toEqual({ out: [], err: ['the Mac is too busy to say which sessions are open; nothing was done'], exitCode: 1 })
    expect([...did, ...other.did, ...silent.did]).toEqual([])
  })

  it('leaves alone one that does not end, and says so when only its tab stays', async () => {
    const deaf = setUp({ deaf: [10] })
    deaf.open(10, 'w-deaf')
    expect(read(await deaf.tools['sessions.close']({ names: 'w-deaf' }))).toEqual({ out: [], err: ['w-deaf was asked to end and has not yet after 0.2 seconds (process 10); nothing more was done to it'], exitCode: 1 })
    expect(deaf.did).toEqual(['SIGTERM 10'])
    const stays = setUp({ iterm: () => { throw new Error('timed out') } })
    stays.open(10, 'w-one')
    expect(read(await stays.tools['sessions.close']({ names: 'w-one' }))).toEqual({ out: ['closed w-one', 'the empty tab stays, iTerm did not close it: w-one'], err: [], exitCode: 0 })
  })
})

describe('what is done, and what was cut off', () => {
  it('lists the finished workers, and why the others are not', async () => {
    const { tools, open } = setUp()
    open(10, 'w-one')
    open(11, 'w-runs', { status: 'shell' })
    open(12, 'w-new', { statusUpdatedAt: Date.now() - 60_000 })
    open(13, 'tutor')
    open(14, 'w-busy', { status: 'busy' })
    expect(read(await tools['sessions.done']({}))).toEqual({ out: ['finished: 1, 2 MB\n  w-one  idle 1 h, 2 MB\nidle, not finished:\n  w-runs: a command still runs'], err: [], exitCode: 0 })
  })

  const ended = (rows: { session: number; ago: number; name?: string | null; why?: string }[]) => writeFileSync(join(root, 'records/ended.jsonl'), rows.map(({ session, ago, name = 'w-a', why = 'other' }) => {
    mkdirSync(join(root, 'claude/projects/x'), { recursive: true })
    writeFileSync(join(root, 'claude/projects/x', `${id(session)}.jsonl`), '{}')
    return JSON.stringify({ at: Date.now() / 1000 - ago, session: id(session), cwd: join(root, 'loose'), why, in_iterm: true, name, model: 'claude-opus-5-6', mode: 'auto' })
  }).join('\n'))

  it('brings back what was cut off together last: workers in their window, the others in one together', async () => {
    const { tools, opened, open } = setUp()
    ended([{ session: 1, ago: 4000 }, { session: 2, ago: 100, name: 'w-myapp-a' }, { session: 3, ago: 90, name: 'tutor' }, { session: 4, ago: 80, name: null }, { session: 5, ago: 70, why: 'prompt_input_exit' }, { session: 6, ago: 60 }])
    open(6, 'w-a')
    expect(read(await tools['sessions.restore']({}))).toEqual({ out: ['back: w-myapp-a', 'back: tutor', 'back: 00000004'], err: [], exitCode: 0 })
    expect(opened).toEqual([
      { line: `cd '${root}/loose' && ${START} --resume ${id(2)} -n 'w-myapp-a' --model 'claude-opus-5-6' --permission-mode 'auto'`, args: ['My App workers', 'title', 'My App workers', 'dock'] },
      { line: `cd '${root}/loose' && claude --resume ${id(3)} -n 'tutor' --model 'claude-opus-5-6' --permission-mode 'auto'`, args: ['Claude Code session', 'window', '', 'shown'] },
      { line: `cd '${root}/loose' && claude --resume ${id(4)} --model 'claude-opus-5-6' --permission-mode 'auto'`, args: ['Claude Code session', 'window', '72', 'shown'] },
    ])
  })

  it('finds a crash though another was closed on purpose since', async () => {
    const { tools, open } = setUp()
    open(3, 'w-closed')
    await tools['sessions.close']({ names: 'w-closed' })
    ended([{ session: 1, ago: 600 }, { session: 2, ago: 599, name: 'w-b' }, { session: 3, ago: 0, name: 'w-closed' }])
    expect(read(await tools['sessions.restore']({}))).toEqual({ out: ['back: w-a', 'back: w-b'], err: [], exitCode: 0 })
  })

  it('does not bring back what was closed on purpose', async () => {
    const { tools, open, opened } = setUp()
    open(1, 'w-one')
    await tools['sessions.close']({ names: 'w-one' })
    ended([{ session: 1, ago: 0 }, { session: 9, ago: 0, name: 'w-nine' }])
    expect(read(await tools['sessions.restore']({})).out).toEqual(['back: w-nine'])
    expect(opened).toHaveLength(1)
  })

  it('says so when nothing was cut off, or when that cannot be known', async () => {
    const { tools } = setUp()
    expect(read(await tools['sessions.restore']({}))).toEqual({ out: [], err: [expect.stringMatching(/^which sessions were cut off cannot be known: no hook of yours/)], exitCode: 1 })
    ended([{ session: 1, ago: 4000 }])
    expect(read(await tools['sessions.restore']({ minutes: '10' }))).toEqual({ out: [], err: ['nothing was cut off in the last 10 minutes'], exitCode: 1 })
  })
})

describe('the command line', () => {
  it('takes many names, a model anywhere, and any text to type', () => {
    expect(sessionsArgsBlock('sessions.close', ['w-one', '--anyway', 'w-two'])).toEqual(['--anyway=true', '--names=w-one\nw-two'])
    expect(sessionsArgsBlock('sessions.new', ['w-one', '--model', 'opus', '.'])).toEqual(['--name=w-one', '--model=opus', '--folder=.'])
    expect(sessionsArgsBlock('sessions.type', ['w-one', '--x y'])).toEqual(['--name=w-one', '--text=--x y'])
    expect(() => sessionsArgsBlock('sessions.close', ['w-one', '--force'])).toThrow('not known: --force')
    expect(() => sessionsArgsBlock('sessions.new', ['w-one', '.', '--model'])).toThrow('--model needs a model id')
  })

  it('prints the words alone, what went wrong to stderr, and ends with the exit code', () => {
    const [out, err] = [vi.spyOn(process.stdout, 'write').mockReturnValue(true), vi.spyOn(process.stderr, 'write').mockReturnValue(true)]
    const before = process.exitCode
    try {
      expect(printLines({ ok: true, data: { lines: [{ text: 'closed a', isError: false }, { text: 'left open b', isError: true }], exitCode: 1 } }, 'text')).toBe(true)
      expect([out.mock.calls, err.mock.calls, process.exitCode]).toEqual([[['closed a\n']], [['left open b\n']], 1])
      expect(printLines({ ok: true, data: { report: 'x' } }, 'text')).toBe(false)
    } finally { process.exitCode = before; out.mockRestore(); err.mockRestore() }
  })
})

describe('the command and the app are kept apart', () => {
  it('refuses in the app, where there are no tools', async () => {
    await expect(runSessionsCapabilityBlock('sessions.type', { name: 'w-one', text: 'y' })).rejects.toThrow(/command line only/)
  })

  it('no file the app is made of types into a terminal, or takes the tools of the command', () => {
    const base = join(__dirname, '..')
    const files = execFileSync('grep', ['-rlE', 'write text|sessionsTools\'|agent/sessions', 'src', 'electron/src', '--include=*.ts', '--include=*.tsx'], { cwd: base, encoding: 'utf8' }).trim().split('\n')
    // They only name the file, in a comment.
    const loads = files.filter(file => existsSync(join(base, file)) && readFileSync(join(base, file), 'utf8').split('\n').some(line => !/^\s*(\/\/|\*|\/\*)/.test(line) && /write text|sessionsTools|agent\/sessions/.test(line)))
    expect(loads).toEqual([])
  })
})
