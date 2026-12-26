import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { thisMacBlock } from '../electron/src/lego_blocks/thisMacBlock'

// The switches of Settings ▸ This Mac on a made-up home and a launchd that only writes down what it is told.
// Nothing here touches this Mac's own jobs.

const GUARD = 'com.thinkingspace.memory-guard'
const WATCH = 'com.thinkingspace.sessions-watch'
const RENEW = 'com.thinkingspace.ios-auto-renew'
const MODEL = 'org.example.my-model'
let home: string
let loaded: Map<string, string>
let disabled: Set<string>
let did: string[]

beforeEach(() => { home = realpathSync(mkdtempSync(join(tmpdir(), 'this-mac-'))); loaded = new Map(); disabled = new Set(); did = [] })
afterEach(() => rmSync(home, { recursive: true, force: true }))

const at = (...parts: string[]) => join(home, ...parts)
const put = (file: string, text: string | object) => { mkdirSync(dirname(at(file)), { recursive: true }); writeFileSync(at(file), typeof text === 'string' ? text : JSON.stringify(text)) }
const plist = (label: string) => `Library/LaunchAgents/${label}.plist`
const json = (file: string) => JSON.parse(readFileSync(at(file), 'utf8')) as Record<string, unknown>

function mac(more: Partial<Parameters<typeof thisMacBlock>[0]> = {}) {
  put('app/this-mac/memory_guard.py', 'print("guard")')
  put('app/cli/sessions-watch.mjs', 'watch()')
  return thisMacBlock({
    platform: 'darwin', isInstalled: true, home, program: '/Applications/T & S.app/T', resources: at('app'), uid: 501,
    run: async (program, args) => {
      if (args[0] === 'list') return `PID\tStatus\tLabel\n${[...loaded].map(([label, words]) => `${words}\t${label}`).join('\n')}`
      if (args[0] === 'print-disabled') return [...disabled].map(label => `\t"${label}" => disabled`).join('\n')
      if (program.endsWith('xcode-select')) return '/Library/Developer'
      if (program.endsWith('plutil')) return readFileSync(args[args.length - 1], 'utf8')
      if (args[0] === 'enable') disabled.delete(args[1].split('/')[2])
      if (args[0] === 'disable') disabled.add(args[1].split('/')[2])
      did.push(args.join(' '))
      return ''
    },
    load: async (label) => { loaded.set(label, '77\t0'); did.push(`load ${label}`) },
    unload: async (label) => { loaded.delete(label); did.push(`unload ${label}`) },
    provision: async () => { did.push('provision') },
    schedules: () => [{ key: 'one', title: 'One', enabled: true, schedule: { kind: 'calendar', entries: [{ hour: 5, minute: 0 }, { hour: 15, minute: 30 }] } }],
    ...more,
  })
}
async function stateOf(one: ReturnType<typeof mac>) {
  const state = await one.read()
  if (!state.can) throw new Error(state.why)
  return state
}

describe('a script that comes with the app', () => {
  it('runs from a copy when it is switched on, and nothing is left of it when it is off', async () => {
    const one = mac()
    expect((await stateOf(one)).sessions).toMatchObject({ isOn: false, isLoaded: false })
    await one.set('sessions', true)
    await one.set('memory', true)
    expect(readFileSync(at('.thinking-space/this-mac/sessions-watch.mjs'), 'utf8')).toBe('watch()')
    expect(readFileSync(at(plist(WATCH)), 'utf8')).toContain('<string>/Applications/T &amp; S.app/T</string>')
    if (process.platform === 'darwin') for (const label of [WATCH, GUARD]) execFileSync('/usr/bin/plutil', ['-lint', at(plist(label))])
    expect(await stateOf(one)).toMatchObject({ sessions: { isOn: true, isLoaded: true, isFailing: false }, memory: { isOn: true, isLoaded: true } })
    await one.set('sessions', false)
    expect(existsSync(at(plist(WATCH)))).toBe(false)
    expect(did).toEqual([`load ${WATCH}`, `load ${GUARD}`, `unload ${WATCH}`])
  })

  it('is renewed with the app when it is on, and left alone when nothing changed or it is off', async () => {
    const one = mac()
    await one.set('memory', true)
    did = []
    await one.refresh()
    expect(did).toEqual([])
    put('app/this-mac/memory_guard.py', 'print("newer")')
    await one.refresh()
    expect(did).toEqual([`load ${GUARD}`])
    expect(readFileSync(at('.thinking-space/this-mac/memory_guard.py'), 'utf8')).toBe('print("newer")')
  })

  it('says when it does not run or ends badly, and what it did last', async () => {
    const one = mac()
    await one.set('memory', true)
    put('.thinking-space/logs/this-mac/memory.log', '2026-12-25 15:24:00 watching\nTraceback\n2026-12-25 15:25:03 COULD NOT STOP 12\n')
    loaded.set(GUARD, '-\t1')
    const { memory } = await stateOf(one)
    expect(memory.isFailing).toBe(true)
    expect(memory.log?.map(({ text, isBad }) => [text, isBad])).toEqual([['COULD NOT STOP 12', true], ['watching', false]])
    loaded.set(GUARD, '-\t-15') // ended from outside
    expect((await stateOf(one)).memory.isFailing).toBe(false)
    loaded.clear()
    expect((await stateOf(one)).memory).toMatchObject({ isOn: true, isLoaded: false })
  })
})

it('a log keeps its last thousand lines, in the same file, for what goes on writing to it', async () => {
  const file = '.thinking-space/logs/this-mac/sessions.log'
  const line = (number: number) => `2026-12-25 15:25:03 ${'x'.repeat(80)} ${number}`
  put(file, `${Array.from({ length: 3000 }, (_, number) => line(number)).join('\n')}\n`)
  const { ino } = statSync(at(file))
  const { sessions } = await stateOf(mac())
  expect(sessions.log?.[0].text).toMatch(/ 2999$/)
  expect(readFileSync(at(file), 'utf8')).toBe(`${Array.from({ length: 1000 }, (_, number) => line(2000 + number)).join('\n')}\n`)
  expect(statSync(at(file)).ino).toBe(ino)
})

describe('the local model', () => {
  const linked = async () => {
    put('models/scripts/serve.py', '')
    put(plist(MODEL), { Label: MODEL, ProgramArguments: ['/usr/bin/python3', at('models/scripts/serve.py')] })
    const one = mac()
    const [job] = await one.jobsIn(at('models'))
    await one.link({ folder: at('models'), label: job.label })
    return one
  }

  it('is the job that runs something in the folder: not one from elsewhere, and none of the app’s own', async () => {
    await linked()
    put('modelsX/a.py', '')
    put(plist('org.example.beside'), { Label: 'org.example.beside', ProgramArguments: [at('modelsX/a.py')] })
    put(plist('org.example.lies'), { Label: 'another', ProgramArguments: [at('models/scripts/serve.py')] })
    put(plist('com.thinkingspace.mine'), { Label: 'com.thinkingspace.mine', ProgramArguments: [at('models/scripts/serve.py')] })
    expect((await mac().jobsIn(at('models'))).map(({ label }) => label)).toEqual([MODEL])
  })

  it('stays off after a restart, and its own file is never touched', async () => {
    const one = await linked()
    const before = readFileSync(at(plist(MODEL)), 'utf8')
    await one.set('model', false)
    expect((await stateOf(one)).model).toMatchObject({ isOn: false, isLoaded: false })
    await one.set('model', true)
    expect((await stateOf(one)).model).toMatchObject({ isOn: true, isRunning: true })
    expect(did).toEqual([`disable gui/501/${MODEL}`, `unload ${MODEL}`, `enable gui/501/${MODEL}`, `load ${MODEL}`])
    expect(readFileSync(at(plist(MODEL)), 'utf8')).toBe(before)
  })

  it('shows its own log: the newest named after it, without each call it answered, and nothing without one', async () => {
    const one = await linked()
    expect((await stateOf(one)).model?.log).toBeNull()
    put(plist(MODEL), { Label: MODEL, ProgramArguments: [at('models/scripts/serve.py')], StandardOutPath: at('Logs/my-model.launchd.log') })
    put('Logs/another.log', '2026-12-26 10:00:00 not its own\n')
    put('Logs/my-model.launchd.log', 'Traceback\n')
    utimesSync(at('Logs/my-model.launchd.log'), 1, 1)
    put('Logs/my-model.log', '2026-12-26 22:23:05,429 [supervisor] state=starting\n2026-12-26 22:23:06,551 [engine] "POST /v1/chat HTTP/1.1" 200 -\n2026-12-26 22:23:07,971 [supervisor] state=ready\n')
    expect((await stateOf(one)).model?.log?.map(({ text }) => text)).toEqual(['[supervisor] state=ready', '[supervisor] state=starting'])
  })

  it('is known to the memory guard, and comes back when the guard is switched off while it made room', async () => {
    const one = await linked()
    await one.set('memory', true)
    expect(readFileSync(at(plist(GUARD)), 'utf8')).toContain(`<key>GUARD_MODEL</key><string>${MODEL}</string>`)
    put('.thinking-space/this-mac/stopped-model', '')
    did = []
    await one.set('memory', false)
    expect(did).toEqual([`unload ${GUARD}`, `load ${MODEL}`])
    expect(existsSync(at('.thinking-space/this-mac/stopped-model'))).toBe(false)
    await one.link(null)
    expect((await stateOf(one)).model).toBeNull()
    await expect(one.set('model', true)).rejects.toThrow('Link the folder')
  })
})

describe('the rest', () => {
  it('the renewals: each app on each device, switched, and asked to try now', async () => {
    const one = mac()
    expect((await stateOf(one)).renew).toBeNull()
    await expect(one.renewNow()).rejects.toThrow()
    put(plist(RENEW), {})
    put('.thinking-space/ios-auto-renew.json', { apps: [{ bundle: 'org.x', app: '/b/Garden.app', devices: ['U1', 'U2'] }] })
    put('.thinking-space/ios-auto-renew-state.json', { 'org.x': { 'name:U1': 'Phone', 'device:U1': '1798904114', 'says:U1': '✗ build failed', 'bad:U1': '1798000000', 'bad:U2': '0' } })
    expect((await stateOf(one)).renew?.apps).toEqual([{ bundle: 'org.x', name: 'Garden', devices: [
      { name: 'Phone', until: new Date(1798904114e3).toISOString(), says: '✗ build failed', since: null, badSince: new Date(1798e9).toISOString() },
      { name: '', until: null, says: '', since: null, badSince: null },
    ] }])
    await one.renewNow()
    expect(existsSync(at('.thinking-space/this-mac/renew-now'))).toBe(true)
    expect(did).toEqual([`kickstart gui/501/${RENEW}`])
    await one.set('renew', false)
    expect((await stateOf(one)).renew?.isOn).toBe(false)
  })

  it('Telegram and the health check: only with a bot, kept beside each other, and no key leaves', async () => {
    const one = mac()
    expect(await stateOf(one)).toMatchObject({ telegram: null, health: null, schedules: [{ key: 'one', times: ['05:00', '15:30'] }] })
    put('.thinking-space/secrets.json', { telegram: { bot_token: 'very-secret', chat_id: 7 } })
    put('.thinking-space/scheduler/state.json', { lastHeartbeatCheck: '2026-12-26T13:10:00Z', telegram: { okAt: '2026-12-26T13:10:00Z', failedSince: null } })
    await one.set('telegram', false)
    await one.set('health', false)
    expect(json('.thinking-space/this-mac.json')).toEqual({ version: 1, telegram: false, health: false, model: null })
    expect(did).toEqual(['provision'])
    const state = await stateOf(one)
    expect(state).toMatchObject({ telegram: { isOn: false, okAt: '2026-12-26T13:10:00Z' }, health: { isOn: false } })
    expect(JSON.stringify(state)).not.toContain('very-secret')
  })

  it('is for Macs, and for the installed app', async () => {
    expect(await mac({ platform: 'win32' }).read()).toEqual({ can: false, why: 'not-a-mac' })
    const working = mac({ isInstalled: false })
    expect(await working.read()).toEqual({ can: false, why: 'development' })
    await expect(working.set('memory', true)).rejects.toThrow('Macs only')
    await working.refresh()
    expect(did).toEqual([])
  })
})
