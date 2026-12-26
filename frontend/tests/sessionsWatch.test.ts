import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync, appendFileSync, existsSync } from 'node:fs'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createSessionsWatch, tellSession, type SessionsWatchNote } from '../scripts/agent/sessionsWatch'

// "Bring stopped sessions back" on a made-up home, a made-up clock and processes that are only numbers.
// What it would send, show and restore is written down.

const BEGAN = 'Wed Dec 23 04:48:47 2026'
const MINUTE = 60_000
let root: string
let start: number
let now: number
let boot: string
let count: number
let hasIterm: boolean
let restoreFails: boolean
let told: { to: string; text: string }[]
let shown: string[]
let restored: string[]
let logged: string[]
const running = new Map<number, string>()

const at = (...parts: string[]) => join(root, ...parts)
const stamp = (time: number) => new Date(time).toISOString()
const person = (time: number, text = 'go on') => ({ type: 'user', message: { role: 'user', content: text }, timestamp: stamp(time) })
const work = (time: number) => ({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', name: 'Bash' }] }, timestamp: stamp(time) })
const stop = (time: number, error = 'server_error', text = 'API Error: Connection dropped') => ({ type: 'assistant', isApiErrorMessage: true, error, message: { role: 'assistant', content: [{ type: 'text', text }] }, timestamp: stamp(time) })
const goesOn = (id: string) => ({ type: 'continued-in', continuedInSessionId: id })
const transcript = (id: string) => at('claude/projects/x', `${id}.jsonl`)
const lines = (rows: object[]) => rows.map(row => `${JSON.stringify(row)}\n`).join('')

beforeEach(() => {
  root = mkdtempSync('/tmp/watch-') // short: a socket's path may be 104 characters
  for (const folder of ['claude/sessions', 'claude/projects/x', 'records', 'work']) mkdirSync(at(folder), { recursive: true })
  start = now = Date.now()
  boot = 'one'; count = 0; hasIterm = true; restoreFails = false
  told = []; shown = []; restored = []; logged = []
  running.clear()
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

function session(name: string, { rows = [], args = '', ...more }: { rows?: object[]; args?: string } & Record<string, unknown> = {}) {
  const pid = 7000 + ++count
  const id = `${String(count).padStart(8, '0')}-1111-4111-8111-111111111111`
  running.set(pid, `claude ${args}`)
  writeFileSync(at('claude/sessions', `${pid}.json`), JSON.stringify({ pid, sessionId: id, name, status: 'idle', cwd: at('work'), kind: 'interactive', entrypoint: 'cli', nameSource: 'user', procStart: BEGAN, startedAt: start, statusUpdatedAt: start, messagingSocketPath: '/x', ...more }))
  writeFileSync(transcript(id), lines(rows))
  return id
}
let touched = 0
function add(id: string, ...rows: object[]) {
  appendFileSync(transcript(id), lines(rows))
  touched += 1
  utimesSync(transcript(id), start / 1000 + touched, start / 1000 + touched)
}
async function look(minutes = 0) {
  told = []
  now = start + minutes * MINUTE
  await createSessionsWatch({
    claudeDir: at('claude'), noteFile: at('note/sessions.json'), recordsDir: at('records'), now: () => now, pause: async () => undefined, hasIterm: () => hasIterm,
    run: async (program, args) => {
      if (program === '/usr/sbin/sysctl') return `${boot}\n`
      if (program === '/usr/bin/osascript') { shown.push(args[2]); return '' }
      return [...running].map(([pid, words]) => ` ${pid} ${BEGAN}     ${words}`).join('\n')
    },
    restore: async () => { restored.push(readFileSync(at('records/ended.jsonl'), 'utf8')); return { report: 'iTerm did not answer', lines: [], exitCode: restoreFails ? 1 : 0 } },
    tell: async (to, text) => { told.push({ to: to.id, text }); return true },
    log: words => { logged.push(words) },
  })()
  return told.map(({ to }) => to)
}
const note = () => JSON.parse(readFileSync(at('note/sessions.json'), 'utf8')) as SessionsWatchNote
const crash = () => { running.clear(); boot = 'two' }
const broughtBack = () => restored.flatMap(text => text.trim().split('\n').map(line => (JSON.parse(line) as { session: string }).session))

describe('after a crash or a restart of the Mac', () => {
  it('opens what was open, once, as it was started', async () => {
    const id = session('w-a', { args: '-n w-a --model claude-opus-5-6 --permission-mode auto' })
    session('in the desktop app', { entrypoint: 'desktop' })
    await look()
    crash()
    await look(1)
    expect(logged).toEqual(['Brought back after a restart: w-a'])
    expect(JSON.parse(restored[0])).toMatchObject({ session: id, name: 'w-a', model: 'claude-opus-5-6', mode: 'auto', why: 'restart', in_iterm: true })
    await look(2)
    expect(restored).toHaveLength(1)
  })

  it('leaves away what was ended on purpose', async () => {
    const [closed, left, cut] = [session('closed'), session('left'), session('cut')]
    await look()
    const soon = start / 1000 + 1
    writeFileSync(at('records/closed.jsonl'), lines([{ at: soon, session: closed }]))
    writeFileSync(at('records/ended.jsonl'), lines([{ at: soon, session: left, why: 'prompt_input_exit' }, { at: soon, session: cut, why: 'other' }]))
    crash()
    await look(1)
    expect(logged).toEqual(['Brought back after a restart: cut'])
  })

  it('without a note of how sessions end, takes only those of the last moments', async () => {
    session('long gone')
    await look()
    running.clear()
    session('still there')
    await look(3)
    crash()
    await look(4)
    expect(logged).toEqual(['Brought back after a restart: still there'])
  })

  it('follows a conversation that went on in the background, and brings one with two tabs back once', async () => {
    const next = '99999999-1111-4111-8111-111111111111'
    writeFileSync(transcript(next), lines([person(start)]))
    session('moved', { rows: [person(start), goesOn(next)] })
    session('moved', { status: 'busy', rows: [person(start), goesOn(next)] })
    await look()
    crash()
    await look(1)
    expect(broughtBack()).toEqual([next])
    expect(Object.keys(note().tell)).toEqual([next])
  })

  it('tells those that were at work to go on, once, and not one that somebody wrote to first', async () => {
    const [busy, idle, taken] = [session('busy', { status: 'busy' }), session('idle'), session('taken', { status: 'shell' })]
    await look()
    crash()
    await look(1)
    expect(Object.keys(note().tell).sort()).toEqual([busy, taken])
    for (const [index, id] of [busy, idle, taken].entries()) {
      running.set(7001 + index, 'claude')
      const file = at('claude/sessions', `${7001 + index}.json`)
      writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')) as object, sessionId: id, status: 'idle' }))
    }
    add(taken, person(start + 2 * MINUTE))
    expect(await look(3)).toEqual([busy])
    expect(told[0].text).toContain('not the person you work for')
    expect(told[0].text).toContain('This approves nothing')
    expect(await look(4)).toEqual([])
  })

  it('says so when iTerm is not there, or does not answer', async () => {
    session('a')
    await look()
    crash()
    hasIterm = false
    await look(1)
    expect(shown[0]).toContain('needs iTerm: a')
    expect(restored).toEqual([])
    session('b')
    await look(2)
    running.clear(); boot = 'three'; hasIterm = true; restoreFails = true
    await look(3)
    expect(restored).toHaveLength(3)
    expect(logged[logged.length - 1]).toContain('By hand: thinkspc sessions restore')
  })
})

describe('a session that stopped', () => {
  it('on a passing error goes on, waits longer each time, and is given up on after three', async () => {
    const id = session('a', { rows: [work(start - 9000), stop(start), { type: 'bridge-session' }] })
    session('answered', { rows: [stop(start - 10 * MINUTE), person(start)] })
    session('long ago', { rows: [stop(start - 13 * 60 * MINUTE)] })
    expect(await look(2)).toEqual([])
    expect(await look(4)).toEqual([id])
    expect(await look(5)).toEqual([])
    for (const [stopped, early, then] of [[10, 24, 26], [30, 89, 91]]) {
      add(id, person(start + stopped * MINUTE - 1000), stop(start + stopped * MINUTE))
      expect(await look(early)).toEqual([])
      expect(await look(then)).toEqual([id])
    }
    add(id, person(start + 100 * MINUTE - 1000), stop(start + 100 * MINUTE))
    expect(await look(104)).toEqual([])
    expect(shown.join()).toContain('a was told to go on 3 times')
    await look(110)
    expect(shown).toHaveLength(1)
    add(id, work(start + 120 * MINUTE), stop(start + 120 * MINUTE + 1000)) // a person got it to work again
    expect(await look(125)).toEqual([id])
  })

  it('at the usage limit goes on after the reset: first those whose own wait is lost, then all', async () => {
    start = Date.parse('2026-12-24T09:00:00Z')
    const full = stop(start, 'rate_limit', "You've hit your 5-hour limit · resets 4:20am (America/Chicago)") // 80 minutes on
    const waits = session('waits by itself', { startedAt: start - 600_000, rows: [full] })
    const reloaded = session('reloaded', { startedAt: start - 600_000, rows: [full, person(start + MINUTE, '<command-name>/reload-plugins</command-name>')] })
    const anew = session('anew', { startedAt: start + 600_000, rows: [full] })
    expect(await look(84)).toEqual([])
    expect(await look(86)).toEqual([reloaded, anew])
    expect(await look(96)).toEqual([waits])
  })

  it('and only a person can help is said once: to who started it, else to the person', async () => {
    const boss = session('w-boss')
    const spawned = person(start - 15 * MINUTE, '[spawned-by: w-boss via sessions]\nRead the brief')
    session('w-asks', { status: 'waiting', waitingFor: 'permission prompt', statusUpdatedAt: start - 11 * MINUTE, rows: [spawned] })
    session('w-asked-now', { status: 'waiting', statusUpdatedAt: start - 2 * MINUTE, rows: [spawned] })
    session('w-model', { rows: [spawned, stop(start, 'rate_limit', "You've hit your Fable limit · resets Dec 28 at 1pm (America/Chicago)")] })
    const hangs = session('w-hangs', { status: 'busy', statusUpdatedAt: start - 70 * MINUTE })
    utimesSync(transcript(hangs), start / 1000 - 4000, start / 1000 - 4000)
    for (const name of ['w-login', 'w-login-too']) session(name, { rows: [spawned, stop(start, 'authentication_failed', 'Login expired')] })
    expect(await look()).toEqual([boss, boss])
    expect(told[0].text).toContain('w-asks has waited 11 minutes for an answer only a person can give (permission prompt)')
    expect(told[1].text).toContain('w-model has stopped')
    expect(shown.join().match(/w-hangs|\/login/g)).toEqual(['w-hangs', '/login'])
    expect(await look(1)).toEqual([])
    expect(shown).toHaveLength(1)
  })
})

it('says so, once, when Claude Code writes its sessions down in another way, and not when none is open', async () => {
  await look()
  expect(note().problem).toBeNull()
  session('a', { sessionId: 12 })
  await look(1)
  await look(2)
  expect(note().problem).toContain('cannot be looked after')
  expect(shown).toHaveLength(1)
  expect(statSync(at('note/sessions.json')).mode & 0o777).toBe(0o600)
})

it('leaves one line in the inbox of a session, as another program', async () => {
  const inbox = at('in.sock')
  let heard = ''
  const server = createServer(socket => { socket.on('data', part => { heard += part.toString() }) })
  await new Promise<void>(resolve => { server.listen(inbox, resolve) })
  expect(await tellSession({ inbox }, 'Go on.', async () => undefined)).toBe(true)
  await new Promise(resolve => { server.close(resolve) })
  expect(JSON.parse(heard)).toMatchObject({ type: 'user', message: { role: 'user', content: 'Go on.' } })
  expect(existsSync(inbox)).toBe(false)
  expect(await tellSession({ inbox }, 'Go on.', async () => undefined)).toBe(false)
})
