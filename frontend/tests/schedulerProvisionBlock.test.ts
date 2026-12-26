// Installing schedules, and Run now, with stand-ins for launchd, Electron and
// the network, in a made-up home folder.

import { EventEmitter } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fake = vi.hoisted(() => ({
  home: '',
  loaded: new Set<string>(),
  calls: [] as string[][],
  child: null as null | (EventEmitter & { kill: ReturnType<typeof vi.fn>; killed: boolean }),
  electron: () => {
    const app = { isPackaged: false, getPath: (name: string) => (name === 'home' ? fake.home : `${fake.home}/data`) }
    return { app, default: { app } }
  },
}))

vi.mock('electron', () => fake.electron())
vi.mock('../electron/node_modules/electron', () => fake.electron())

vi.mock('child_process', () => {
  const execFile = (_command: string, args: string[], _options: unknown, done: (err: Error | null, out?: { stdout: string }) => void) => {
    fake.calls.push(args)
    const label = args[args.length - 1].replace(/^.*\//, '').replace(/\.plist$/, '')
    if (args[0] === 'bootout') fake.loaded.delete(label)
    if (args[0] === 'bootstrap') fake.loaded.add(label)
    done(null, { stdout: [...fake.loaded].map((l) => `-\t0\t${l}`).join('\n') })
  }
  const spawn = () => fake.child
  return { execFile, spawn, default: { execFile, spawn } }
})

// In development the runner is found beside the built block, which is one folder deeper.
vi.mock('fs', async (original) => {
  const fs = await original<typeof import('node:fs')>()
  const source = (await import('node:path')).resolve(__dirname, '../electron/resources')
  const readFileSync = ((file: string, ...rest: []) =>
    fs.readFileSync(String(file).replace(/^.*\/resources\/scheduler\//, `${source}/scheduler/`), ...rest)) as typeof fs.readFileSync
  return { ...fs, readFileSync, default: { ...fs, readFileSync } }
})

const LABEL = 'test.job'
const installDir = () => join(fake.home, '.thinking-space/scheduler')
const plist = (label: string) => join(fake.home, 'Library/LaunchAgents', `${label}.plist`)
const callsFor = (verb: string, label: string) => fake.calls.filter((a) => a[0] === verb && a[a.length - 1].includes(label)).length

function save(schedule: unknown) {
  mkdirSync(join(fake.home, 'data/state/schedules'), { recursive: true })
  writeFileSync(join(fake.home, 'data/state/schedules/job.json'), JSON.stringify({
    key: 'job', label: LABEL, title: 'Job', enabled: true, managedBy: 'thinking-space', schedule,
    execution: { kind: 'shell', command: '/bin/echo', args: [] },
  }))
}
const calendar = { kind: 'calendar', entries: [{ hour: 9, minute: 0 }] }
const windowed = { kind: 'window', start: { hour: 8, minute: 0 }, stop: { hour: 18, minute: 0 } }

const provision = async () => (await import('../electron/src/lego_blocks/schedulerProvisionBlock')).provisionSchedulerBlock()

beforeEach(() => {
  fake.home = mkdtempSync(join(tmpdir(), 'scheduler-provision-'))
  fake.loaded.clear()
  fake.calls.length = 0
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  rmSync(fake.home, { recursive: true, force: true })
})

it('takes off the agent that answered messages to the bot, where an older version put it', async () => {
  const old = 'com.thinkingspace.scheduler.telegram-poll'
  mkdirSync(join(fake.home, 'Library/LaunchAgents'), { recursive: true })
  writeFileSync(plist(old), '')
  fake.loaded.add(old)
  await provision()
  expect([existsSync(plist(old)), fake.loaded.has(old)]).toEqual([false, false])
})

describe('installing schedules', () => {
  it('installs every file the runner imports', async () => {
    await provision()
    const have = readdirSync(installDir())
    for (const file of have) {
      for (const [, name] of readFileSync(join(installDir(), file), 'utf-8').matchAll(/from '\.\/([^']+)'/g)) {
        expect(have).toContain(name)
      }
    }
  })

  it('leaves a running schedule alone when the app was updated', async () => {
    save(calendar)
    await provision()
    fake.calls.length = 0
    writeFileSync(join(installDir(), 'runner.mjs'), '// an older version')
    expect((await provision()).runnerChanged).toBe(true)
    // bootout ends the run that is going on.
    expect(callsFor('bootout', LABEL)).toBe(0)
  })

  it('two at once run one after the other, and a schedule deleted meanwhile is not installed', async () => {
    save(calendar)
    const first = provision()
    const second = provision()
    rmSync(join(fake.home, 'data/state/schedules/job.json'))
    const results = await Promise.all([first, second])
    expect(results.map((each) => each.scheduleResults.length)).toEqual([0, 0])
    expect(existsSync(plist(LABEL))).toBe(false)
  })

  it('a schedule deleted during a provisioning stays deleted', async () => {
    const { provisionSettledBlock } = await import('../electron/src/lego_blocks/schedulerProvisionBlock')
    const { removePlistBlock } = await import('../electron/src/lego_blocks/launchctlBlock')
    save(calendar)
    const running = provision()
    await vi.waitFor(() => expect(existsSync(plist(LABEL))).toBe(true)) // in the middle of it
    await provisionSettledBlock() // as schedules:delete does (startOrder.test.ts)
    await removePlistBlock(LABEL)
    rmSync(join(fake.home, 'data/state/schedules/job.json'))
    await running
    await provision()
    expect(existsSync(plist(LABEL))).toBe(false)
    expect(fake.loaded.has(LABEL)).toBe(false)
  })

  it('loads a schedule again that launchd lost, and stops nothing for it', async () => {
    save(calendar)
    await provision()
    fake.loaded.delete(LABEL)
    fake.calls.length = 0
    await provision()
    expect(fake.loaded.has(LABEL)).toBe(true)
    expect(callsFor('bootout', LABEL)).toBe(0)
  })

  it('removes the end of a window when the schedule is no longer one', async () => {
    save(windowed)
    await provision()
    expect(existsSync(plist(`${LABEL}.stop`))).toBe(true)
    save(calendar)
    await provision()
    expect(existsSync(plist(`${LABEL}.stop`))).toBe(false)
    expect(fake.loaded.has(`${LABEL}.stop`)).toBe(false)
  })
})

describe('Run now', () => {
  async function runFor(schedule: unknown, ms: number) {
    mkdirSync(installDir(), { recursive: true })
    writeFileSync(join(installDir(), 'runner.mjs'), '')
    fake.child = Object.assign(new EventEmitter(), { kill: vi.fn(), killed: false })
    vi.useFakeTimers()
    const { runScheduleBlock } = await import('../electron/src/lego_blocks/scheduleRunnerBlock')
    const run = runScheduleBlock({ key: 'job', enabled: true, schedule } as Parameters<typeof runScheduleBlock>[0])
    await vi.advanceTimersByTimeAsync(ms)
    const kills = fake.child.kill.mock.calls.length
    fake.child.emit('close', 0, null)
    await run
    return kills
  }

  it('lets the runner end a run at its limit and tell of it', async () => {
    expect(await runFor(calendar, 12 * 60_000)).toBe(0)
  })

  it('says so when the schedule runs already, and does not show the other run as this one', async () => {
    mkdirSync(installDir(), { recursive: true })
    writeFileSync(join(installDir(), 'runner.mjs'), '')
    mkdirSync(join(fake.home, 'data/transcripts/job'), { recursive: true })
    writeFileSync(join(fake.home, 'data/transcripts/job/20260102-030405.log'), 'still going')
    fake.child = Object.assign(new EventEmitter(), { kill: vi.fn(), killed: false })
    const { runScheduleBlock } = await import('../electron/src/lego_blocks/scheduleRunnerBlock')
    const run = runScheduleBlock({ key: 'job', enabled: true, schedule: calendar } as Parameters<typeof runScheduleBlock>[0])
    fake.child.emit('close', 75, null)
    expect(await run).toMatchObject({ transcriptFilename: '', errorMessage: 'Not started: it is running already.' })
  })

  it('does not end a window schedule after ten minutes', async () => {
    expect(await runFor(windowed, 3 * 60 * 60_000)).toBe(0)
  })
})

describe('the runs before', () => {
  it('show the turns that answered a reply in Telegram too', async () => {
    const dir = join(fake.home, 'data/transcripts/job')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, '20260102-090000.log'), 'first turn')
    writeFileSync(join(dir, '20260102-091500-resume.log'), 'the answer')
    const { listTranscriptsBlock, readTranscriptBlock } = await import('../electron/src/lego_blocks/transcriptStoreBlock')
    const runs = listTranscriptsBlock('job')
    expect(runs.map((r) => r.filename)).toEqual(['20260102-091500-resume.log', '20260102-090000.log'])
    expect(runs[0].startedAt).toBe(new Date(2026, 0, 2, 9, 15).toISOString())
    expect(readTranscriptBlock('job', runs[0].filename)).toBe('the answer')
  })
})

describe('a push through ntfy', () => {
  it('can be sent with any title', async () => {
    mkdirSync(join(fake.home, 'data/state'), { recursive: true })
    writeFileSync(join(fake.home, 'data/state/notifications.json'), JSON.stringify({ ntfy: { topic: 'made-up' } }))
    let title = ''
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      // As the real one does: refuses a header that is not Latin.
      title = new Headers(init.headers).get('Title')!
      return new Response('')
    })
    const { notifyNtfyBlock } = await import('../electron/src/lego_blocks/notificationsBlock')
    expect(await notifyNtfyBlock({ title: '🔔 test', message: 'x' })).toEqual({ sent: true })
    expect(Buffer.from(title.split('?')[3], 'base64').toString()).toBe('🔔 test')
  })
})
