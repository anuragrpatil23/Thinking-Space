import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { runSessionsCapabilityBlock, sessionsArgsBlock } from '@/services/lego_blocks/units/sessionsCapabilityBlock'
import { createSessionsTools } from '../scripts/agent/sessionsTools'

// `thinkspc sessions` on stand-ins: a made-up home, processes that are only
// numbers, and an iTerm that writes down what it was asked.

const BEGAN = 'Wed Dec 23 04:48:47 2026'
const NOW = Date.parse('2026-12-23T12:00:00Z')
const id = (number: number) => `${String(number).padStart(8, '0')}-1111-4111-8111-111111111111`
let root: string
beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'sessions-command-')))
  for (const name of ['claude/sessions', 'claude/projects', 'code', 'profiles']) mkdirSync(join(root, name), { recursive: true })
  writeFileSync(join(root, 'brief.md'), 'Do it.')
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

function transcript(number: number, name: string | null, { folder = join(root, 'code'), minutes = 60, more = [] as object[], entrypoint = 'cli' } = {}) {
  const home = join(root, 'claude/projects', folder.replace(/[^A-Za-z0-9]/g, '-'))
  mkdirSync(home, { recursive: true })
  const file = join(home, `${id(number)}.jsonl`)
  writeFileSync(file, [{ type: 'user', cwd: folder, entrypoint }, ...(name ? [{ type: 'custom-title', customTitle: name }] : []), ...more].map(entry => JSON.stringify(entry)).join('\n'))
  utimesSync(file, new Date(NOW - minutes * 60_000), new Date(NOW - minutes * 60_000))
}

interface SetUp { iterm?: string; began?: string; deaf?: number[]; unsaved?: string; callerTab?: string | null; appears?: boolean; claudeDir?: string; whileChecking?: () => void; defaults?: { model: string; compactAt: string } }
function setUp({ iterm, began = BEGAN, deaf = [], unsaved = '', callerTab = 'TAB-1', appears = true, claudeDir = join(root, 'claude'), whileChecking, defaults = { model: '', compactAt: '' } }: SetUp = {}) {
  const running = new Set<number>()
  const did: string[] = []
  const opened: { line: string; args: string[] }[] = []
  /** `pid`: also its terminal, and 100 less its tab's place. */
  const open = (pid: number, name: string, more: Record<string, unknown> = {}) => {
    running.add(pid)
    writeFileSync(join(root, 'claude/sessions', `${pid}.json`), JSON.stringify({
      pid, procStart: BEGAN, sessionId: id(pid), cwd: join(root, 'code'), name, nameSource: 'user', kind: 'interactive', status: 'idle', statusUpdatedAt: NOW - 60 * 60_000, ...more,
    }))
  }
  const tools = createSessionsTools({
    claudeDir, launchDir: join(root, 'launch'), profilesDir: join(root, 'profiles'), callerDir: root, callerTab, ownPid: 5000, now: () => NOW, opensWithinMs: 0, helpersEndWithinMs: 0,
    defaults: () => defaults,
    projects: () => [{ names: ['My App', 'my-app', 'app'], folders: [join(root, 'code')] }, { names: ['Garden'], folders: [] }],
    isAlive: pid => running.has(pid),
    askToEnd: (pid, signal) => { did.push(`${signal} ${pid}`); if (!deaf.includes(pid)) running.delete(pid) },
    git: async (_folder, args) => {
      whileChecking?.()
      if (args[0] === 'rev-parse') return `${root}/code\n`
      if (args[0] === 'status') return unsaved
      if (args[0] === 'for-each-ref') return 'refs/heads/main\n'
      return args[0] === 'rev-list' ? '0\n' : ''
    },
    run: async (program, args, script = '') => {
      if (program === '/usr/bin/env') return began
      if (program === '/bin/ps') {
        if (args[1] === 'pid=,ppid=') return '5000 4000\n4000 150\n150 1\n'
        if (args[1] === 'pid=,ppid=,rss=') return [...running].map(pid => `${pid} 1 2048`).join('\n')
        const asked = args.includes('-p') ? args[args.length - 1].split(',').map(Number) : []
        const found = asked.filter(pid => running.has(pid))
        // As ps does when there is nobody.
        if (args.includes('-p') && found.length === 0) throw new Error('Command failed')
        return found.map(pid => `${pid} ttys${pid} claude`).join('\n')
      }
      if (script.includes('write text')) { did.push(`type ${args[1]} ${args[2]}`); return iterm ?? 'typed' }
      if (script.includes('close session')) { did.push(`close ${args[1]}`); return 'none' }
      const [, cmd, ...rest] = args
      const line = readFileSync(cmd.split(' ').pop()!, 'utf8').split('\n').slice(1).join('\n').trim()
      opened.push({ line, args: rest })
      if (appears) open(900 + opened.length, /-n '([^']+)'/.exec(line)?.[1] ?? 'none')
      return iterm ?? 'opened'
    },
  })
  return { tools, did, opened, open, running }
}

describe('starting a session', () => {
  it('names it, gives it its brief and the mode of the session that asks, and opens it in the window of its project', async () => {
    const { tools, opened, open } = setUp()
    open(150, 'boss')
    transcript(150, 'boss', { more: [{ type: 'permission-mode', permissionMode: 'auto' }] })
    const { report } = await tools['sessions.new']({ name: 'w-one', folder: 'code', brief: 'brief.md', model: 'opus', compactAt: '50' })
    expect(report).toBe(`started w-one in ${root}/code, in the window "My App workers", on opus`)
    // What the shell makes of it, with a claude that only repeats its words.
    const said = execFileSync('/bin/sh', ['-c', `claude() { echo "$CLAUDE_AUTOCOMPACT_PCT_OVERRIDE"; pwd; printf '<%s>' "$@"; }\n${opened[0].line}`], { encoding: 'utf8' })
    expect(said).toBe(`50\n${root}/code\n<-n><w-one><--model><opus><--permission-mode><auto><[spawned-by: boss via thinkspc sessions]\nRead the brief at ${root}/brief.md and carry it out.>`)
    expect(opened[0].args).toEqual(['My App workers', '', 'dock'])
  })

  it('passes on neither a model nor a mode that nobody chose, and never the one that asks nothing', async () => {
    const { tools, opened, open } = setUp()
    open(150, 'boss')
    transcript(150, 'boss', { more: [{ type: 'permission-mode', permissionMode: 'bypassPermissions' }] })
    await tools['sessions.new']({ name: 'w-one', folder: 'code' })
    expect(opened[0].line).toBe(`cd '${root}/code' && claude -n 'w-one'`)
  })

  it('starts on what the person set when the command does not say, and the option wins', async () => {
    const { tools, opened } = setUp({ defaults: { model: 'claude-opus-5-6', compactAt: '50' } })
    transcript(1, 'w-a')
    await tools['sessions.new']({ name: 'w-one', folder: 'code' })
    await tools['sessions.new']({ name: 'w-two', folder: 'code', model: 'haiku', compactAt: '80' })
    await tools['sessions.restore']({ names: 'w-a' })
    expect(opened.map(({ line }) => line.split(' && ')[1])).toEqual([
      "CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=50 claude -n 'w-one' --model 'claude-opus-5-6'", "CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=80 claude -n 'w-two' --model 'haiku'",
      `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=50 claude --resume ${id(1)} -n 'w-a'`,
    ])
  })

  it('takes the project from the name before the folder, and has a window for what is in none', async () => {
    const { tools, opened } = setUp()
    mkdirSync(join(root, 'elsewhere'))
    await tools['sessions.new']({ name: 'w-garden-beds', folder: 'code' })
    await tools['sessions.new']({ name: 'w-gardening', folder: 'elsewhere' })
    await tools['sessions.new']({ name: 'w-two', folder: 'code', window: 'Mine' })
    await tools['sessions.new']({ name: 'w-three', folder: 'code', window: 'here' })
    expect(opened.map(({ args }) => args)).toEqual([['Garden workers', '', 'dock'], ['elsewhere workers', '', 'dock'], ['Mine', '', 'dock'], ['Claude Code session', 'TAB-1', 'dock']])
  })

  it('gives iTerm a profile that closes the tab and names the window, once', async () => {
    const { tools } = setUp()
    await tools['sessions.new']({ name: 'w-one', folder: 'code' })
    await tools['sessions.new']({ name: 'w-two', folder: 'code' })
    const files = readdirSync(join(root, 'profiles'))
    expect(files).toHaveLength(1)
    const [profile] = JSON.parse(readFileSync(join(root, 'profiles', files[0]), 'utf8')).Profiles
    expect(profile).toMatchObject({ Name: 'My App workers', 'Custom Window Title': 'My App workers', 'Close Sessions On End': true })
    expect(profile.Guid).toMatch(/^[0-9A-F]{8}(-[0-9A-F]{4}){3}-[0-9A-F]{12}$/)
  })

  it('refuses what cannot be right, with nothing opened', async () => {
    const { tools, opened, open } = setUp({ callerTab: null })
    open(10, 'w-open')
    const good = { name: 'w-one', folder: 'code' }
    for (const [bad, why] of [
      [{ name: 'w-open' }, /open already/], [{ name: '--resume' }, /A name/], [{ name: 'a\nb' }, /A name/], [{ folder: 'gone' }, /no folder/], [{ brief: 'gone.md' }, /no brief/],
      [{ model: '--x' }, /model/], [{ compactAt: '500' }, /percent/], [{ window: 'here' }, /iTerm tab/],
    ] as const) await expect(tools['sessions.new']({ ...good, ...bad })).rejects.toThrow(why)
    expect(opened).toEqual([])
  })

  it('says so when Claude Code does not appear, or has never run', async () => {
    expect((await setUp({ appears: false }).tools['sessions.new']({ name: 'w-one', folder: 'code' })).report).toMatch(/does not say yet that it runs/)
    await expect(setUp({ claudeDir: join(root, 'none') }).tools['sessions.done']({})).rejects.toThrow('Claude Code has not run on this Mac yet.')
  })
})

describe('typing', () => {
  it('goes to the terminal of that one session', async () => {
    const { tools, did, open } = setUp()
    open(10, 'w-one')
    open(11, 'w-one-more')
    await tools['sessions.type']({ name: 'w-one', text: '/compact' })
    expect(did).toEqual(['type /dev/ttys10 /compact'])
  })

  it('never answers a question the person was asked, and types nothing where it is not sure', async () => {
    const { tools, did, open } = setUp()
    open(10, 'w-asks', { status: 'waiting' })
    open(11, 'w-two')
    open(12, 'w-two')
    open(13, 'w-back', { kind: 'bg' })
    for (const name of ['w-asks', 'w-two', 'w-back', 'w-gone']) await expect(tools['sessions.type']({ name, text: 'y' })).rejects.toThrow()
    await expect(tools['sessions.type']({ name: 'w-asks', text: 'one\ntwo' })).rejects.toThrow(/one line/)
    expect(did).toEqual([])
    const other = setUp({ began: 'Wed Dec 23 09:00:00 2026' })
    other.open(10, 'w-one')
    await expect(other.tools['sessions.type']({ name: 'w-one', text: 'y' })).rejects.toThrow(/Nothing was typed/)
    expect(other.did).toEqual([])
  })
})

describe('closing', () => {
  it('ends the named ones and no other', async () => {
    const { tools, running, open } = setUp()
    for (const [pid, name] of [[10, 'w-one'], [11, 'w-two'], [12, 'w-one-more']] as const) open(pid, name)
    expect((await tools['sessions.close']({ names: 'w-one\nw-two' })).report).toBe('closed w-one\nclosed w-two')
    expect([...running]).toEqual([12])
  })

  it('refuses with the reason, closes the others, and closes it when told anyway', async () => {
    const { tools, running, open } = setUp()
    open(10, 'w-busy', { status: 'busy' })
    open(11, 'w-asks', { status: 'waiting' })
    open(12, 'w-runs', { status: 'shell' })
    open(13, 'w-odd', { status: 'a newer word' })
    open(14, 'w-one')
    const said = await tools['sessions.close']({ names: 'w-busy\nw-asks\nw-runs\nw-odd\nw-one\nw-gone' }).catch((error: Error) => error.message)
    expect(said).toBe([
      'left open w-busy: it is at work; --anyway closes it all the same', 'left open w-asks: it waits for an answer; --anyway closes it all the same',
      'left open w-runs: a command still runs; --anyway closes it all the same', 'left open w-odd: whether it is at work is not known; --anyway closes it all the same',
      'closed w-one', 'left open w-gone: no open session of that name',
    ].join('\n'))
    expect([...running]).toEqual([10, 11, 12, 13])
    await tools['sessions.close']({ names: 'w-busy', anyway: 'true' })
    expect([...running]).toEqual([11, 12, 13])
  })

  it('leaves one with files not committed, and one that was given work meanwhile', async () => {
    const files = setUp({ unsaved: ' M a\0?? b\0' })
    files.open(10, 'w-one')
    await expect(files.tools['sessions.close']({ names: 'w-one' })).rejects.toThrow('left open w-one: 2 files not saved; --anyway closes it all the same')
    const meanwhile = setUp({ whileChecking: () => meanwhile.open(10, 'w-one', { status: 'busy' }) })
    meanwhile.open(10, 'w-one')
    await expect(meanwhile.tools['sessions.close']({ names: 'w-one' })).rejects.toThrow(/it changed/)
    expect([...files.did, ...meanwhile.did]).toEqual([])
  })

  it('never ends the one that asks, two of a name, or a program that was given the number', async () => {
    const { tools, did, open } = setUp()
    open(150, 'boss')
    open(11, 'w-two')
    open(12, 'w-two')
    for (const names of ['boss', 'w-two']) await expect(tools['sessions.close']({ names, anyway: 'true' })).rejects.toThrow(/left open/)
    expect(did).toEqual([])
    const other = setUp({ began: 'Wed Dec 23 09:00:00 2026' })
    other.open(10, 'w-one')
    await expect(other.tools['sessions.close']({ names: 'w-one', anyway: 'true' })).rejects.toThrow(/nothing was done/)
    expect(other.did).toEqual([])
  })
})

describe('what is done, and what ended', () => {
  it('lists the finished workers, and why the others are not', async () => {
    const { tools, open } = setUp()
    open(10, 'w-one')
    open(11, 'w-runs', { status: 'shell' })
    open(12, 'w-new', { statusUpdatedAt: NOW - 60_000 })
    open(13, 'tutor')
    open(14, 'w-busy', { status: 'busy' })
    expect((await tools['sessions.done']({})).report).toBe('finished: 1, 2 MB\n  w-one  idle 1 h, 2 MB\nidle, not finished:\n  w-runs: a command still runs')
  })

  it('lists what ended together, without what is open, old, or was one question of a program', async () => {
    const { tools, open } = setUp()
    transcript(1, 'w-a', { minutes: 5 })
    transcript(2, 'tutor', { minutes: 5.2 })
    transcript(3, 'w-before', { minutes: 90 })
    transcript(4, 'w-old', { minutes: 3000 })
    transcript(5, 'asked', { entrypoint: 'sdk-cli' })
    transcript(6, 'w-open')
    open(6, 'w-open')
    const { report } = await tools['sessions.restore']({})
    expect(report.split('\n').slice(1, 5).map(line => line.trim().split('  ')[1] ?? '')).toEqual(['w-a', 'tutor', '', 'w-before'])
    for (const name of ['w-old', 'asked', 'w-open']) expect(report).not.toContain(name)
  })

  it('brings back only the named ones: a worker in its window, another where it is seen', async () => {
    const { tools, opened } = setUp()
    transcript(1, 'w-a')
    transcript(2, 'tutor')
    transcript(3, 'w-twice')
    transcript(4, 'w-twice')
    expect((await tools['sessions.restore']({ names: `w-a\n${id(2).slice(0, 8)}`, compactAt: '50' })).report).toBe('back: w-a\nback: 00000002')
    expect(opened).toEqual([
      { line: `cd '${root}/code' && CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=50 claude --resume ${id(1)} -n 'w-a'`, args: ['My App workers', '', 'dock'] },
      { line: `cd '${root}/code' && CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=50 claude --resume ${id(2)} -n 'tutor'`, args: ['Restored sessions', '', 'shown'] },
    ])
    await expect(tools['sessions.restore']({ names: 'w-twice' })).rejects.toThrow(/say which by its id: 0000000[34], 0000000[34]/)
  })
})

describe('the command and the app are kept apart', () => {
  it('takes many names, and flags beside them', () => {
    expect(sessionsArgsBlock('sessions.close', ['w-one', '--anyway', 'w-two'])).toEqual(['--anyway=true', '--names=w-one\nw-two'])
    expect(sessionsArgsBlock('sessions.new', ['w-one', '.', '--model', 'opus'])).toEqual(['--name=w-one', '--folder=.', '--model=opus'])
    expect(sessionsArgsBlock('sessions.restore', [])).toEqual([])
  })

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
