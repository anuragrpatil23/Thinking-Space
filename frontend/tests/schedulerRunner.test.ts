// The scheduler's runner, run as launchd runs it, in a made-up home folder.
// Nothing real is touched: HOME and the data folder are temporary, `fetch` is a
// stand-in that writes down what would have been sent, and no launchd or pmset
// is called. Each test is a way a run went wrong while nobody was looking.

import { spawn, type ChildProcess } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const SOURCE = resolve(__dirname, '../electron/resources/scheduler')

// Stands in for the network and moves the clock. `net.json` lists the next
// answers: a status number, or "refused" (never reached) or "lost" (no answer).
const STAND_IN = `
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
const home = process.env.HOME
const offset = Number(process.env.CLOCK_OFFSET_MS ?? 0)
if (offset) {
  const Real = Date
  // \`slept\`: how long the Mac slept in the middle of a run.
  const slept = () => { try { return Number(readFileSync(home + '/slept', 'utf-8')) } catch { return 0 } }
  globalThis.Date = class extends Real {
    constructor(...a) { if (a.length) super(...a); else super(Real.now() + offset + slept()) }
    static now() { return Real.now() + offset + slept() }
  }
}
globalThis.fetch = async (url, init = {}) => {
  let plan = []
  try { plan = JSON.parse(readFileSync(home + '/net.json', 'utf-8')) } catch {}
  const next = plan.length ? plan.shift() : 200
  writeFileSync(home + '/net.json', JSON.stringify(plan))
  new Headers(init.headers)
  let body = init.body
  try { body = JSON.parse(init.body) } catch {}
  appendFileSync(home + '/sent.jsonl', JSON.stringify({ url: String(url), body, headers: init.headers, answer: next }) + '\\n')
  if (next === 'refused') throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } })
  if (next === 'lost') throw Object.assign(new Error('timed out'), { name: 'TimeoutError' })
  if (typeof next === 'object') return Response.json(next)
  return new Response('{}', { status: next })
}
`

// A run that waits for the test's word. It ends too when the test's folder is gone: one that missed the word went on for
// ever, and 133 of them did (2026-12-26).
const WAITS = 'while [ ! -e go ] && [ -d data ]'

interface Sent { url: string; body: { text?: string; parse_mode?: string } & string; headers: Record<string, string>; answer: unknown }

let home: string
let children: ChildProcess[]

const path = (...parts: string[]) => join(home, ...parts)
const lockPath = (key: string) => path('.thinking-space/scheduler/locks', `${key}.lock`)
const readJson = (file: string) => JSON.parse(readFileSync(file, 'utf-8'))
const stateOf = (key: string) => {
  try { return readJson(path('.thinking-space/scheduler/state.json')).schedules[key] ?? {} } catch { return {} }
}
const lines = <T>(file: string): T[] =>
  existsSync(file) ? readFileSync(file, 'utf-8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
const sent = () => lines<Sent>(path('sent.jsonl'))
const timesRun = (name: string) => (existsSync(path(name)) ? readFileSync(path(name), 'utf-8').trim().split('\n').length : 0)

// A time that is well past at any hour these tests run. Catch-up leaves the first two minutes
// after a time to launchd, so with a fixed midnight they failed from 00:00 to 00:02.
const HOUR_BEFORE = (Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date())) + 23) % 24
const AT_MIDNIGHT = { schedule: { kind: 'calendar', entries: [{ hour: 0, minute: 0 }] } }

function schedule(key: string, script: string, overrides: Record<string, unknown> = {}) {
  mkdirSync(path('data/state/schedules'), { recursive: true })
  writeFileSync(path('data/state/schedules', `${key}.json`), JSON.stringify({
    key, label: `test.${key}`, title: key, enabled: true, managedBy: 'thinking-space',
    execution: { kind: 'shell', command: '/bin/sh', args: ['-c', script], cwd: home },
    schedule: { kind: 'calendar', entries: [{ hour: HOUR_BEFORE, minute: 0 }] },
    createdAt: '2020-01-01T00:00:00Z', updatedAt: '2020-01-01T00:00:00Z',
    ...overrides,
  }))
}

/** Shorten a named constant in this test's own copy of the runner. */
function shorten(name: string, ms: number) {
  for (const file of readdirSync(path('runner'))) {
    const source = readFileSync(path('runner', file), 'utf-8')
    const next = source.replace(new RegExp(`const ${name} = [^;]+;`), `const ${name} = ${ms};`)
    if (next !== source) { writeFileSync(path('runner', file), next); return }
  }
  throw new Error(`no constant ${name}`)
}

function start(args: string[], env: Record<string, string> = {}) {
  const child = spawn(process.execPath, ['--import', path('stand-in.mjs'), path('runner/runner.mjs'), ...args], {
    cwd: home,
    env: { PATH: '/usr/bin:/bin', HOME: home, THINKING_SPACE_USERDATA: path('data'), TZ: 'Asia/Kolkata', ...env },
    stdio: 'ignore',
  })
  children.push(child)
  const done = new Promise<number | null>((r) => child.on('close', (code) => r(code)))
  return { child, done }
}
const run = (args: string[], env?: Record<string, string>) => start(args, env).done

async function until(what: () => boolean) {
  while (!what()) await new Promise((r) => setTimeout(r, 20))
}

/** Milliseconds to add to the clock so that it reads `iso`. */
const clockAt = (iso: string) => ({ CLOCK_OFFSET_MS: String(Date.parse(iso) - Date.now()) })

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'scheduler-runner-'))
  children = []
  cpSync(SOURCE, path('runner'), { recursive: true })
  writeFileSync(path('stand-in.mjs'), STAND_IN)
  mkdirSync(path('.thinking-space'), { recursive: true })
  writeFileSync(path('.thinking-space/secrets.json'), JSON.stringify({ telegram: { bot_token: 'made-up', chat_id: 1 } }))
})

afterEach(() => {
  for (const child of children) if (child.exitCode === null) child.kill('SIGKILL')
  try { chmodSync(path('data/transcripts/job'), 0o755) } catch { /* only one test locks it */ }
  rmSync(home, { recursive: true, force: true })
})

describe('one run for each time', () => {
  it('runs a missed time once, however often it is looked for', async () => {
    schedule('job', 'echo x >> ran')
    await run(['catchup-check'])
    await run(['catchup-check'])
    expect(timesRun('ran')).toBe(1)
  })

  it('does not run a time again when launchd is late for it', async () => {
    // After the Mac changes time zone launchd keeps the old one until a restart:
    // it fires hours late, for a time catch-up has already done.
    schedule('job', 'echo x >> ran', { schedule: { kind: 'calendar', entries: [{ hour: 5, minute: 0 }, { hour: 20, minute: 0 }] } })
    await run(['catchup-check'], clockAt('2026-12-17T05:05:00+05:30'))
    expect(timesRun('ran')).toBe(1)
    await run(['run', 'job'], clockAt('2026-12-17T16:30:00+05:30'))
    expect(timesRun('ran')).toBe(1)
    await run(['run', 'job'], clockAt('2026-12-17T20:00:01+05:30'))
    expect(timesRun('ran')).toBe(2)
  })

  it('runs when launchd is a moment early', async () => {
    schedule('job', 'echo x >> ran', { schedule: { kind: 'calendar', entries: [{ hour: 5, minute: 0 }, { hour: 20, minute: 0 }] } })
    await run(['run', 'job'], clockAt('2026-12-17T05:00:01+05:30'))
    await run(['run', 'job'], clockAt('2026-12-17T19:59:55+05:30'))
    expect(timesRun('ran')).toBe(2)
    await run(['catchup-check'], clockAt('2026-12-17T20:05:00+05:30'))
    expect(timesRun('ran')).toBe(2)
  })

  it('runs once when the clocks go back and the time comes twice', async () => {
    const TZ = 'America/Chicago'
    schedule('job', 'echo x >> ran', { schedule: { kind: 'calendar', entries: [{ hour: 1, minute: 30 }] } })
    await run(['run', 'job'], { TZ, ...clockAt('2026-11-01T01:30:01-05:00') })
    await run(['run', 'job'], { TZ, ...clockAt('2026-11-01T01:30:01-06:00') })
    await run(['catchup-check'], { TZ, ...clockAt('2026-11-01T01:40:00-06:00') })
    expect(timesRun('ran')).toBe(1)
  })

  it('runs once when the clocks go forward over the time', async () => {
    const TZ = 'America/Chicago'
    schedule('job', 'echo x >> ran', { schedule: { kind: 'calendar', entries: [{ hour: 2, minute: 30 }] } })
    await run(['run', 'job'], { TZ, ...clockAt('2026-03-07T02:30:01-06:00') })
    for (const at of ['03:00:01', '03:05:00', '03:31:00', '03:36:00', '04:00:00']) {
      await run([at === '03:00:01' ? 'run' : 'catchup-check', 'job'], { TZ, ...clockAt(`2026-03-08T${at}-05:00`) })
    }
    expect(timesRun('ran')).toBe(2)
  })

  it('does not run a time that launchd took while catch-up was busy with another', async () => {
    schedule('a-slow', `touch slow-on; ${WAITS}; do sleep 0.05; done`)
    schedule('b', 'echo x >> ran')
    const catchup = start(['catchup-check'])
    await until(() => existsSync(path('slow-on')))
    await run(['run', 'b'])
    writeFileSync(path('go'), '')
    await catchup.done
    expect(timesRun('ran')).toBe(1)
  })

  it('does not run a new or changed schedule for a time before it was saved', async () => {
    schedule('job', 'echo x >> ran', { updatedAt: new Date().toISOString() })
    await run(['catchup-check'])
    expect(timesRun('ran')).toBe(0)
  })

  it('remembers every schedule when many end together', async () => {
    const keys = Array.from({ length: 10 }, (_, i) => `job-${i}`)
    for (const key of keys) schedule(key, `${WAITS}; do sleep 0.01; done`)
    const all = keys.map((key) => run(['run', key]))
    await until(() => keys.every((key) => existsSync(lockPath(key))))
    writeFileSync(path('go'), '')
    await Promise.all(all)
    expect(keys.filter((key) => !stateOf(key).lastEndedAt)).toEqual([])
  })

  it('after a week off runs the last missed time, not all of them', async () => {
    schedule('job', 'echo x >> ran', AT_MIDNIGHT)
    await run(['run', 'job'], clockAt('2026-12-01T00:00:01+05:30'))
    await run(['catchup-check'], clockAt('2026-12-08T09:00:00+05:30'))
    await run(['catchup-check'], clockAt('2026-12-08T09:05:00+05:30'))
    expect(timesRun('ran')).toBe(2)
  })
})

describe('a run that is long, stuck or cut off', () => {
  it('is not started a second time while it still runs, however long that is', async () => {
    schedule('job', `echo x >> ran; ${WAITS}; do sleep 0.05; done`)
    const first = start(['run', 'job'])
    await until(() => existsSync(path('ran')))
    const longAgo = new Date(Date.now() - 60 * 60_000)
    utimesSync(lockPath('job'), longAgo, longAgo)
    await run(['run', 'job', '--origin', 'fire-now'])
    writeFileSync(path('go'), '')
    await first.done
    expect(timesRun('ran')).toBe(1)
  })

  it('ends a run that does not listen when told to stop', async () => {
    shorten('DEFAULT_TIMEOUT_MS', 300)
    shorten('STOP_GRACE_MS', 200)
    schedule('job', `trap '' TERM; ${WAITS}; do sleep 0.2; done`)
    await run(['run', 'job'])
    expect(existsSync(lockPath('job'))).toBe(false)
    expect(stateOf('job').lastSignal).toBe('SIGKILL')
    expect(sent()).toHaveLength(1)
  })

  it('ends when the run is over though something it started lives on', async () => {
    shorten('STOP_GRACE_MS', 200)
    schedule('job', `(${WAITS}; do sleep 0.2; done) & exit 0`)
    await run(['run', 'job'])
    writeFileSync(path('go'), '')
    expect(stateOf('job').lastExitCode).toBe(0)
    expect(existsSync(lockPath('job'))).toBe(false)
  })

  it('told to stop, stops its work, writes it down and says so', async () => {
    schedule('job', 'touch on; exec sleep 600')
    const r = start(['run', 'job'])
    await until(() => existsSync(path('on')))
    r.child.kill('SIGTERM')
    await r.done
    expect(existsSync(lockPath('job'))).toBe(false)
    expect(stateOf('job').lastSignal).toBe('SIGTERM')
    expect(sent()).toHaveLength(1)
  })

  it('cut off by a crash or a restart, is told once and not done again', async () => {
    schedule('job', 'echo x >> ran; exec sleep 3')
    const r = start(['run', 'job'])
    await until(() => existsSync(path('ran')))
    r.child.kill('SIGKILL')
    await r.done
    await run(['catchup-check'])
    await run(['catchup-check'])
    expect(timesRun('ran')).toBe(1)
    expect(existsSync(lockPath('job'))).toBe(false)
    expect(sent().map((m) => m.body.text)).toEqual([expect.stringContaining('cut off')])
  })

  it('keeps running when its log cannot be written', async () => {
    schedule('job', 'echo x >> ran')
    mkdirSync(path('data/transcripts/job'), { recursive: true })
    chmodSync(path('data/transcripts/job'), 0o555)
    expect(await run(['run', 'job'])).toBe(0)
    expect(timesRun('ran')).toBe(1)
    expect(stateOf('job').lastExitCode).toBe(0)
    expect(existsSync(lockPath('job'))).toBe(false)
  })

  it('does nothing, and says so, when it cannot write down that it ran', async () => {
    // It would otherwise be done again every five minutes for as long as the disk is full.
    schedule('job', 'echo x >> ran')
    mkdirSync(path('.thinking-space/scheduler/state.json'), { recursive: true })
    await run(['run', 'job'])
    await run(['catchup-check'])
    await run(['catchup-check'])
    expect(timesRun('ran')).toBe(0)
    expect(sent()).toHaveLength(1)
    expect(existsSync(lockPath('job'))).toBe(false)
  })
})

describe('a window schedule', () => {
  const window = { kind: 'window', start: { hour: 22, minute: 0 }, stop: { hour: 6, minute: 0 } }

  it('does not start after its end, when the Mac slept through it', async () => {
    schedule('job', 'echo x >> ran', { schedule: window })
    await run(['run', 'job'], clockAt('2026-12-17T08:00:00+05:30'))
    expect(timesRun('ran')).toBe(0)
    await run(['run', 'job'], clockAt('2026-12-18T01:00:00+05:30'))
    expect(timesRun('ran')).toBe(1)
  })

  it('ends at its end though nothing told it to', async () => {
    shorten('WINDOW_CHECK_MS', 100)
    schedule('job', 'touch on; exec sleep 600', { schedule: window })
    await run(['run', 'job'], clockAt('2026-12-18T05:59:58+05:30'))
    expect(existsSync(path('on'))).toBe(true)
    expect(stateOf('job').lastSignal).toBe('SIGTERM')
  })

  it('is not ended at once when the Mac wakes in it and launchd brings the end that was slept through', async () => {
    const clock = clockAt('2026-12-18T01:00:00+05:30')
    schedule('job', 'touch on; exec sleep 600', { schedule: window })
    const r = start(['run', 'job'], clock)
    await until(() => existsSync(path('on')) && !!stateOf('job').runningPid)
    await run(['stop', 'job'], clock)
    await new Promise((done) => setTimeout(done, 200))
    expect(stateOf('job').runningPid).toBeTruthy()
    await run(['stop', 'job'], clockAt('2026-12-18T06:00:00+05:30'))
    await r.done
    expect(stateOf('job').lastSignal).toBe('SIGTERM')
  })

  it('starts again when the Mac slept from one window into the next', async () => {
    shorten('WINDOW_CHECK_MS', 100)
    schedule('job', 'echo x >> ran; exec sleep 600', { schedule: window })
    const r = start(['run', 'job'], clockAt('2026-12-18T01:00:00+05:30'))
    await until(() => timesRun('ran') === 1)
    writeFileSync(path('slept'), String(24 * 60 * 60 * 1000))
    await until(() => timesRun('ran') === 2)
    writeFileSync(path('slept'), String(30 * 60 * 60 * 1000))
    await r.done
    expect(timesRun('ran')).toBe(2)
  })
})

describe('what a run wrote', () => {
  it('keeps a letter that arrives in two parts', async () => {
    schedule('job', "printf 'caf\\303'; sleep 0.2; printf '\\251\\n'")
    await run(['run', 'job'])
    const dir = path('data/transcripts/job')
    expect(readFileSync(join(dir, readdirSync(dir)[0]), 'utf-8')).toContain('café')
  })
})

describe('what is left behind', () => {
  const window = { kind: 'window', start: { hour: 22, minute: 0 }, stop: { hour: 6, minute: 0 } }

  it('the end of a window ends no other program, when the run was cut off and its number was given away', async () => {
    schedule('job', 'echo x', { schedule: window })
    const other = spawn('/bin/sleep', ['30'], { stdio: 'ignore' })
    children.push(other)
    mkdirSync(path('.thinking-space/scheduler/locks'), { recursive: true })
    writeFileSync(path('.thinking-space/scheduler/state.json'), JSON.stringify({ schedules: { job: { runningPid: other.pid } } }))
    writeFileSync(lockPath('job'), JSON.stringify({ pid: 999999, origin: 'launchd', startedAt: '2026-12-18T01:00:00Z' }))
    await run(['stop', 'job'], clockAt('2026-12-18T06:00:00+05:30'))
    await new Promise((r) => setTimeout(r, 100))
    expect(other.signalCode).toBeNull()
    expect(stateOf('job').runningPid).toBeNull()
  })

  it('a window that is ended on time is no failure, also when the program answers with 143', async () => {
    schedule('job', "trap 'exit 143' TERM; touch on; while :; do sleep 0.05; done", { schedule: window })
    const r = start(['run', 'job'], clockAt('2026-12-18T01:00:00+05:30'))
    await until(() => existsSync(path('on')) && !!stateOf('job').runningPid)
    await run(['stop', 'job'], clockAt('2026-12-18T06:00:00+05:30'))
    await r.done
    expect(sent()).toEqual([]) // nothing went wrong
    expect(stateOf('job').consecutiveFailures).toBe(0)
  })

  it('does not do every schedule again when what was done cannot be read', async () => {
    schedule('job', 'echo x >> ran')
    await run(['run', 'job'])
    chmodSync(path('.thinking-space/scheduler/state.json'), 0o000)
    await run(['catchup-check'])
    expect(timesRun('ran')).toBe(1)
    chmodSync(path('.thinking-space/scheduler/state.json'), 0o600)
    expect(stateOf('job').lastEndedAt).toBeTruthy()
  })

  it('a run that cannot be started is told, and holds up none of the others', async () => {
    schedule('a', '', { execution: { kind: 'shell', command: '/bin/echo', args: ['a\0b'], cwd: home } })
    schedule('b', 'echo x >> ran')
    await run(['catchup-check'])
    expect(timesRun('ran')).toBe(1)
    expect(sent().filter((m) => m.body.text?.includes('Job: a') || m.body.text?.includes('*a*'))).toHaveLength(1)
  })
})

describe('what it tells you', () => {
  it('arrives though the text cannot be read as Markdown', async () => {
    schedule('my_job', 'exit 1')
    writeFileSync(path('net.json'), '[400]')
    await run(['run', 'my_job'])
    expect(sent().map((m) => m.answer)).toEqual([400, 200])
    expect(sent()[1].body.parse_mode).toBeUndefined()
  })

  it('is sent again when the network was not there yet', async () => {
    shorten('SEND_RETRY_MS', 10)
    schedule('job', 'exit 1')
    writeFileSync(path('net.json'), '["refused", 502]')
    await run(['run', 'job'])
    expect(sent().map((m) => m.answer)).toEqual(['refused', 502, 200])
  })

  it('is not sent again when it may have arrived', async () => {
    schedule('job', 'exit 1')
    writeFileSync(path('net.json'), '["lost"]')
    await run(['run', 'job'])
    expect(sent()).toHaveLength(1)
  })

  it('gives the time where the Mac is', async () => {
    schedule('job', 'exit 1')
    await run(['run', 'job'], clockAt('2026-12-17T09:15:00+05:30'))
    expect(sent()[0].body.text).toMatch(/09:15.*GMT\+5:30/)
  })

  it('reaches ntfy too for a run nobody started by hand', async () => {
    schedule('job', 'exit 1', { title: 'Tägliche ❌ job' })
    writeFileSync(path('data/state/notifications.json'), JSON.stringify({ ntfy: { topic: 'made-up', server: 'ntfy.test' } }))
    await run(['run', 'job'])
    const push = sent().filter((m) => m.url === 'https://ntfy.test/made-up')
    expect(push).toHaveLength(1)
  })

  it('is nothing when all went well, and one word when what failed works again', async () => {
    schedule('job', '[ -e mended ]')
    schedule('other', 'exit 0')
    for (const key of ['other', 'job', 'job', 'other']) await run(['run', key, '--origin', 'fire-now'])
    expect(sent().map((m) => m.body.text)).toEqual([expect.stringContaining('Failed'), expect.stringContaining('Failed')])
    writeFileSync(path('mended'), '')
    for (let i = 0; i < 2; i++) await run(['run', 'job', '--origin', 'fire-now'])
    expect(sent().slice(2).map((m) => m.body.text)).toEqual(['✅ *job*\nIt works again.'])
  })
})

describe('the health check', () => {
  const check = () => run(['heartbeat-check'])
  const told = () => sent().filter(({ url }) => url.endsWith('/sendMessage')).map(({ body }) => body.text)
  const kept = () => readJson(path('.thinking-space/scheduler/state.json'))

  it('asks whether the bot answers, sends nobody anything, and keeps since when it does not', async () => {
    shorten('SEND_RETRY_MS', 1)
    await check()
    expect(sent().map(({ url }) => url.split('/').pop())).toEqual(['getMe'])
    expect(kept().telegram).toMatchObject({ failedSince: null })
    const { okAt } = kept().telegram
    writeFileSync(path('net.json'), JSON.stringify([401]))
    await check()
    expect(kept().telegram).toMatchObject({ okAt, reason: 'http_401' })
    const { failedSince } = kept().telegram
    writeFileSync(path('net.json'), JSON.stringify([401]))
    await check()
    expect(kept().telegram.failedSince).toBe(failedSince)
    await check()
    expect(kept().telegram.failedSince).toBeNull()
  })

  it('sends nothing at all when Telegram is switched off', async () => {
    writeFileSync(path('.thinking-space/this-mac.json'), JSON.stringify({ telegram: false }))
    schedule('job', 'exit 1')
    await run(['run', 'job'])
    await check()
    expect(sent()).toEqual([])
    expect(kept().telegram).toBeUndefined()
  })

  // A label no Mac has, looked for in the real launchd, which is only read.
  it.skipIf(process.platform !== 'darwin')('says once a day what is switched on and does not run, but not a model that made room', async () => {
    const label = 'org.example.made-up-model'
    mkdirSync(path('Library/LaunchAgents'), { recursive: true })
    mkdirSync(path('.thinking-space/this-mac'))
    writeFileSync(path('Library/LaunchAgents', `${label}.plist`), '')
    writeFileSync(path('.thinking-space/this-mac.json'), JSON.stringify({ model: { folder: '/x', label } }))
    writeFileSync(path('.thinking-space/this-mac/stopped-model'), '')
    await check()
    expect(told()).toEqual([])
    rmSync(path('.thinking-space/this-mac/stopped-model'))
    await check()
    await check()
    expect(told()).toEqual([expect.stringContaining(`${label}* is switched on, but it does not run`)])
  })
})
