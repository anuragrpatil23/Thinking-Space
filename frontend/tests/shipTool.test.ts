// Shipping by itself (scripts/ship): real git repositories in a temporary folder, and a made-up Mac.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
// @ts-expect-error a plain script, no types
import { versionInStamp, runsOf } from '../scripts/ship/mac.mjs'
// @ts-expect-error a plain script, no types
import { make } from '../scripts/ship/make.mjs'
// @ts-expect-error a plain script, no types
import { recordAt } from '../scripts/ship/record.mjs'
// @ts-expect-error a plain script, no types
import * as repos from '../scripts/ship/repos.mjs'
// @ts-expect-error a plain script, no types
import { verdictIn } from '../scripts/ship/review.mjs'
// @ts-expect-error a plain script, no types
import { markOf, missingReviews, settingsFrom, whyNoYes } from '../scripts/ship/rules.mjs'
// @ts-expect-error a plain script, no types
import { run } from '../scripts/ship/run.mjs'
// @ts-expect-error a plain script, no types
import { isRunning, jobFile, startHelper, takeTool } from '../scripts/ship/start.mjs'
// @ts-expect-error a plain script, no types
import { wordsOf } from '../scripts/ship/ship.mjs'
// @ts-expect-error a plain script, no types
import { switchTo } from '../scripts/ship/switch.mjs'

const MINUTE = 60_000
type Changed = { file: string }
const TABS = 'frontend/src/personal_extension/my-tabs'
let root: string, checkout: string, record: ReturnType<typeof recordAt>

const put = (at: string, text: string) => { mkdirSync(dirname(at), { recursive: true }); writeFileSync(at, text) }
const git = (where: string, ...words: string[]) => execFileSync('git', ['-C', where, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...words], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
/** Committed an hour ago, unless said otherwise: the quiet minutes are over. */
function commit(where: string, file: string, text: string, ago = 60) {
  put(join(where, file), text)
  git(where, 'add', '-A')
  const at = new Date(Date.now() - ago * MINUTE).toISOString()
  execFileSync('git', ['-C', where, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', 'commit', '-qm', `change ${file}`], { env: { ...process.env, GIT_COMMITTER_DATE: at, GIT_AUTHOR_DATE: at } })
}

/** The app is a folder with its stamp; what runs, crashes and is typed is set by the test. */
function madeUpMac() {
  const app = join(root, 'Applications/Thinking Space.app')
  const stampFile = join(app, 'Contents/Resources/local-build')
  const stampOf = () => { try { return readFileSync(stampFile, 'utf8').trim() } catch { return '' } }
  const backup = { stamp: '' }
  const state = { runs: true, idle: 0, crashes: [] as string[], isOnPower: true, start: 'this', quits: true, exits: { check: 0, build: 0, install: 0, phones: 0 } as Record<string, number>, during: {} as Record<string, () => void>, crashAfter: false }
  const ran: string[] = []
  const told: string[] = []
  const stampNow = (version: Record<string, string>) => put(stampFile, `${version.app.slice(0, 9)} now ${version['my-tabs'] ? `my-tabs:${version['my-tabs'].slice(0, 9)}` : 'none'}`)
  const mac = {
    lookAfter: [1, 1], sleep: async () => {}, versionInStamp, stampOf,
    installedApp: () => (existsSync(app) ? app : null),
    runsOf: () => (state.runs ? [1] : []), idleMs: () => state.idle, isOnPower: () => state.isOnPower,
    open: () => { state.runs = true }, quit: async () => { if (state.quits) state.runs = false; return state.quits }, endByForce: () => { state.runs = false },
    putBack: ({ stamp }: { stamp: string }) => { if (backup.stamp !== stamp) return false; put(stampFile, stamp); return true },
    troubleOf: () => ({ lines: [], crashes: [...state.crashes] }), startOf: () => state.start, memoryOf: () => ({ main: 100 }), tooMuchIn: () => [],
    notify: (words: string) => { told.push(words) },
    runInto: async (_file: string, command: string, words: string[]) => {
      const what = words[0] === '--build-only' ? 'build' : words[0] === '--dirty' ? 'phones' : words[0]?.endsWith('install.sh') ? 'install' : 'check'
      ran.push(what)
      state.during[what]?.()
      if (state.exits[what]) return state.exits[what]
      if (what === 'build') mkdirSync(words[1], { recursive: true })
      if (what === 'install') {
        backup.stamp = stampOf()
        stampNow(record.read('ready').version)
        state.runs = true
        if (state.crashAfter) state.crashes.push('crash-2026-12-26-page.txt')
      }
      return command ? 0 : 1
    },
  }
  return { mac, state, ran, told, stampNow }
}
let on: ReturnType<typeof madeUpMac>
const version = () => repos.finishedIn(checkout)
const pass = (review = 'fresh', session = `one-${review}`, at = Date.now() - 30 * MINUTE) => record.addPass({ review, version: version(), session, at })
const makeNow = () => make({ record, mac: on.mac })
const switchNow = () => switchTo({ record, mac: on.mac })
const last = () => on.ran[on.ran.length - 1]
const logged = () => readFileSync(join(record.place, 'ship.log'), 'utf8')

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  root = realpathSync(mkdtempSync(join(tmpdir(), 'ship-')))
  checkout = join(root, 'code')
  mkdirSync(checkout)
  git(checkout, 'init', '-qb', 'main')
  put(join(checkout, '.gitignore'), `${TABS}\nnode_modules\n`)
  put(join(checkout, '.github/CODEOWNERS'), '# protected\n/frontend/guard.ts @x\n/rules/ @x\n')
  put(join(checkout, 'frontend/scripts/app-identity.cjs'), "module.exports = { readAppIdentity: () => ({ name: 'Thinking Space' }) }")
  commit(checkout, 'frontend/src/a.ts', 'one')
  mkdirSync(join(checkout, TABS), { recursive: true })
  git(join(checkout, TABS), 'init', '-qb', 'main')
  commit(join(checkout, TABS), 'list/tab.tsx', 'one')
  record = recordAt(join(root, 'record'))
  record.write('setup', { checkout, mode: 'on' })
  on = madeUpMac()
  on.stampNow(version())
})
afterEach(() => { vi.restoreAllMocks(); rmSync(root, { recursive: true, force: true }) })

describe('what is made', () => {
  it('goes the whole way by itself: passed and quiet, checked, built, put in when nobody is there, watched', async () => {
    commit(checkout, 'frontend/src/a.ts', 'two')
    await makeNow()
    expect(on.ran).toEqual([])
    pass()
    await makeNow()
    expect(on.ran).toEqual(['check', 'build'])
    expect(readFileSync(join(record.place, 'build/frontend/src/a.ts'), 'utf8')).toBe('two')
    await makeNow()
    expect(on.ran).toHaveLength(2) // not made twice
    await switchNow()
    expect(on.ran).not.toContain('install') // somebody is at the Mac
    on.state.idle = 11 * MINUTE
    await switchNow()
    expect(last()).toBe('install')
    expect(logged()).toContain('shipped: ')
    expect([record.read('ready'), record.read('shipping'), record.read('held')]).toEqual([null, null, null])
    await makeNow()
    expect(on.ran).toHaveLength(3)
  })

  it('waits ten minutes after the last change, on power, and not when asked for now', async () => {
    commit(checkout, 'frontend/src/a.ts', 'two', 3)
    pass()
    await makeNow()
    expect(on.ran).toEqual([])
    record.ask('now')
    on.state.isOnPower = false
    await makeNow()
    expect(on.ran).toEqual(['check', 'build'])
    await switchNow()
    expect(last()).toBe('install')
    expect(record.asked('now')).toBeNull()
  })

  it('builds what is committed, never what somebody is just writing', async () => {
    commit(checkout, 'frontend/src/a.ts', 'two')
    pass()
    put(join(checkout, 'frontend/src/a.ts'), 'half a sen')
    await makeNow()
    expect(readFileSync(join(record.place, 'build/frontend/src/a.ts'), 'utf8')).toBe('two')
  })

  it('does not go on when new work came in during the check, nor try a version twice that failed', async () => {
    commit(checkout, 'frontend/src/a.ts', 'two')
    pass()
    on.state.during.check = () => commit(checkout, 'frontend/src/b.ts', 'new')
    await makeNow()
    expect(on.ran).toEqual(['check'])
    on.state.during = {}
    pass()
    on.state.exits.check = 1
    await makeNow(); await makeNow()
    expect(on.ran).toEqual(['check', 'check'])
    expect(on.told).toHaveLength(1)
    commit(checkout, 'frontend/src/b.ts', 'mended')
    pass()
    on.state.exits.check = 0
    await makeNow()
    expect(last()).toBe('build')
  })

  it('on trial only says it, once', async () => {
    record.write('setup', { checkout, mode: 'trial' })
    commit(checkout, 'frontend/src/a.ts', 'two')
    pass()
    await makeNow(); await makeNow()
    expect(on.ran).toEqual([])
    expect(logged().match(/would ship/g)).toHaveLength(1)
  })

  it('ships nothing while held, and not without knowing what is in the app', async () => {
    commit(checkout, 'frontend/src/a.ts', 'two')
    pass()
    record.write('held', { why: 'wait' })
    await makeNow()
    record.remove('held')
    put(join(root, 'Applications/Thinking Space.app/Contents/Resources/local-build'), 'abc123 20261226')
    await makeNow()
    expect(on.ran).toEqual([])
  })

  it('takes the reviews and the check from ship.json in the private repository, as committed', async () => {
    commit(join(checkout, TABS), 'ship.json', JSON.stringify({ reviews: ['work', 'last'] }))
    on.stampNow(version())
    commit(checkout, 'frontend/src/a.ts', 'two')
    pass('work'); pass('last', 'one-work')
    await makeNow()
    expect(on.ran).toEqual([]) // both from one session
    pass('last')
    await makeNow()
    expect(on.ran).toEqual(['check', 'build'])
  })
})

describe('files that protect the person', () => {
  it('waits for one yes, says so once, and takes the yes for exactly that change', async () => {
    commit(checkout, 'frontend/guard.ts', 'weaker')
    pass()
    await makeNow(); await makeNow()
    expect(on.ran).toEqual([])
    expect(on.told).toHaveLength(1)
    const change = repos.changedSince(checkout, versionInApp(), version()).find((one: Changed) => one.file === 'frontend/guard.ts')!
    record.addYes({ mark: markOf(change), at: 1 })
    commit(checkout, 'frontend/src/a.ts', 'two') // elsewhere: the yes holds
    pass()
    await makeNow()
    expect(on.ran).toEqual(['check', 'build'])
    commit(checkout, 'frontend/guard.ts', 'weaker still')
    pass()
    await makeNow()
    expect(on.ran).toHaveLength(2)
  })

  it('does not ask about what is just as in the official version', () => {
    const before = version()
    commit(checkout, 'rules/one.md', 'new rule')
    git(checkout, 'remote', 'add', 'origin', 'https://github.com/anuragrpatil23/Thinking-Space.git')
    git(checkout, 'update-ref', 'refs/remotes/origin/main', 'HEAD')
    commit(checkout, 'src/x.ts', '// SECURITY-CRITICAL: a new one')
    commit(checkout, 'docs/x.md', 'speaks of SECURITY-CRITICAL')
    const asked = (isOfficial: boolean) => repos.protectedOf(checkout, repos.changedSince(checkout, before, version()), { from: before, to: version(), isOfficial }).map((one: Changed) => one.file)
    expect(asked(false)).toEqual(['src/x.ts'])
    expect(asked(true)).toEqual(['rules/one.md', 'src/x.ts'])
  })

  it('counts the tool itself, ship.json and what it has run at a ship', () => {
    const tabs = join(checkout, TABS)
    commit(tabs, 'ship.json', JSON.stringify({ tell: 'python3 mac/after.py' }))
    const before = version()
    commit(tabs, 'ship.json', '{}')
    commit(tabs, 'mac/after.py', 'x')
    commit(tabs, 'notes.ts', '// SECURITY-CRITICAL')
    commit(tabs, 'mac/other.py', 'x')
    commit(checkout, 'frontend/scripts/ship/rules.mjs', 'looser')
    expect(repos.protectedOf(checkout, repos.changedSince(checkout, before, version()), { from: before, to: version(), isOfficial: true }).map((one: Changed) => one.file)).toEqual(['frontend/scripts/ship/rules.mjs', 'mac/after.py', 'notes.ts', 'ship.json'])
  })

  it('takes a yes only from the last reviewer, who made none of the others', () => {
    const passes = [{ review: 'work', session: 'one' }]
    const why = (review: string | undefined, session: string | null, reviews = ['work', 'last']) => whyNoYes({ reviews, review, session, passes })
    expect(why('last', 'two')).toBeNull()
    for (const [review, session] of [['work', 'one'], [undefined, 'two'], ['last', 'one'], ['last', null]] as const) expect(why(review, session)).toBeTruthy()
    expect(why(undefined, 'one', ['fresh'])).toBeNull()
  })

  it('still knows a file that the same change takes off the list', () => {
    const before = version()
    commit(checkout, '.github/CODEOWNERS', '')
    commit(checkout, 'frontend/guard.ts', 'open')
    commit(join(checkout, TABS), 'engines/run.ts', 'x')
    expect(repos.protectedOf(checkout, repos.changedSince(checkout, before, version()), { from: before, to: version(), isOfficial: true }).map((one: Changed) => one.file)).toEqual(['frontend/guard.ts', 'engines/run.ts'])
  })
})
const versionInApp = () => repos.wholeOf(checkout, versionInStamp(on.mac.stampOf()))!

describe('what is put in', () => {
  const ready = async () => { commit(checkout, 'frontend/src/a.ts', 'two'); pass(); await makeNow(); on.state.idle = 11 * MINUTE }

  it('goes in at once when the person presses Restart, and a press with nothing ready is forgotten', async () => {
    record.ask('restart')
    await switchNow()
    await ready()
    on.state.idle = 0
    await switchNow()
    expect(on.ran).not.toContain('install')
    record.ask('restart')
    await switchNow()
    expect(last()).toBe('install')
  })

  it('brings the one before back when the new one crashes, and then waits for somebody', async () => {
    const before = on.mac.stampOf()
    await ready()
    on.state.crashAfter = true
    await switchNow()
    expect(on.mac.stampOf()).toBe(before)
    expect(on.state.runs).toBe(true)
    expect(record.read('held').why).toContain('crashed')
    expect(on.told[0]).toContain('is back')
    pass()
    await makeNow()
    expect(on.ran).toEqual(['check', 'build', 'install'])
  })

  it('takes one that the person closed for closed, not for broken', async () => {
    await ready()
    const { runsOf: runs } = on.mac
    let asked = 0
    on.mac.runsOf = () => (asked++ < 1 ? runs() : [])
    on.state.start = 'none'
    await switchNow()
    expect(record.read('held')).toBeNull()
  })

  it('leaves the app alone when it does not quit, or when it could not be put in', async () => {
    await ready()
    on.state.quits = false
    await switchNow()
    expect(on.ran).not.toContain('install')
    expect(record.read('ready')).not.toBeNull()
    on.state.quits = true
    await switchNow()
    expect(on.ran).not.toContain('install') // it is not asked every minute
    record.ask('restart')
    on.state.exits.install = 3
    const before = on.mac.stampOf()
    await switchNow()
    expect([on.mac.stampOf(), on.state.runs]).toEqual([before, true])
    expect(record.read('held')).not.toBeNull()
  })

  it('never goes back to an older one', async () => {
    await ready()
    commit(checkout, 'frontend/src/a.ts', 'three')
    on.stampNow(version()) // by hand, meanwhile
    await switchNow()
    expect(on.ran).not.toContain('install')
  })

  it('goes on watching after the Mac was restarted, and says so when it broke off before', async () => {
    record.write('shipping', { version: version(), stage: 'watch', app: 'x', before: 'x', phones: false, at: Date.now(), trouble: { lines: [], crashes: [] } })
    on.state.runs = false
    await switchNow()
    expect([record.read('shipping'), record.read('held'), on.state.runs]).toEqual([null, null, true])
    record.write('shipping', { version: version(), stage: 'swap', before: 'x' })
    await switchNow()
    expect(record.read('held').why).toContain('broke off')
  })

  it('sends it to the iPhone and iPad once it has held on the Mac, and only what they would see', async () => {
    writeFileSync(join(root, 'ios-device.json'), '{}')
    await ready()
    await switchNow()
    expect(record.read('last').phones).toBe('waiting')
    await makeNow()
    expect(last()).toBe('phones')
    expect(record.read('last').phones).toBe('done')
    commit(checkout, 'docs/a.md', 'words')
    pass()
    await makeNow(); await switchNow(); await makeNow()
    expect(on.ran.filter(one => one === 'phones')).toHaveLength(1)
  })
})

describe('the helper', () => {
  const fast = { listen: 1, look: 20 }
  const both = () => run({ record, mac: { ...on.mac, sleep: () => new Promise(done => setTimeout(done, 1)) } }, fast)

  it('is there from the pass until the version has held, and then goes by itself', async () => {
    commit(checkout, 'frontend/src/a.ts', 'two', 5)
    pass()
    const over = both()
    await vi.waitFor(() => expect(isRunning(record)).toBe(true))
    expect(on.ran).toEqual([]) // it waits out the quiet minutes
    record.ask('now'); record.ask('make')
    await over
    expect(on.ran).toEqual(['check', 'build', 'install'])
    expect([isRunning(record), record.read('ready')]).toEqual([false, null])
  }, 20_000)

  it('hears a Restart while it checks the next version', async () => {
    commit(checkout, 'frontend/src/a.ts', 'two')
    pass()
    await makeNow()
    commit(checkout, 'frontend/src/a.ts', 'three')
    pass()
    let isIn = false
    const { runInto } = on.mac
    on.mac.runInto = async (file, command, words) => {
      if (words[0] === '-c' && !words[1].includes('tell')) { record.ask('restart'); await vi.waitFor(() => expect(isIn).toBe(true), 10_000) }
      if (words[0]?.endsWith('install.sh')) isIn = true
      return runInto(file, command, words)
    }
    const over = both()
    await vi.waitFor(() => expect(on.ran.filter(one => one === 'build')).toHaveLength(2), 10_000)
    record.ask('restart')
    await over
    expect(on.ran).toEqual(['check', 'build', 'install', 'check', 'build', 'install'])
  }, 30_000)

  it('ends at once where nothing can be done without somebody', async () => {
    commit(checkout, 'frontend/src/a.ts', 'two')
    await both() // not passed
    pass()
    record.write('setup', { checkout, mode: 'off' })
    await both()
    record.write('setup', { checkout, mode: 'on' })
    await makeNow()
    record.write('held', { why: 'wait' }); record.ask('now')
    await both()
    expect(on.ran).toEqual(['check', 'build'])
    expect(record.asked('now')).toBeNull()
  })

  it('is started once, and again when the last one ended just then', async () => {
    const begin = vi.fn(() => { if (begin.mock.calls.length > 1) record.answered('make') })
    await startHelper({ record }, { begin, wait: 1 })
    expect(begin).toHaveBeenCalledTimes(2)
    record.write('running', { pid: process.pid, at: Date.now() })
    setTimeout(() => record.answered('make'), 20)
    await startHelper({ record }, { begin, wait: 1, turns: 2000 })
    expect(begin).toHaveBeenCalledTimes(2)
    record.remove('running')
    await expect(startHelper({ record }, { begin: () => {}, wait: 1, turns: 3 })).rejects.toThrow('could not be started')
  })

  it('is of the version in the app, not of the one that is to ship', () => {
    expect(() => takeTool(checkout, version().app, join(root, 'bin'))).toThrow('by hand')
    commit(checkout, 'frontend/scripts/ship/run.mjs', 'in the app')
    const inApp = version().app
    commit(checkout, 'frontend/scripts/ship/run.mjs', 'looser')
    takeTool(checkout, inApp, join(root, 'bin'))
    expect(readFileSync(join(root, 'bin/run.mjs'), 'utf8')).toBe('in the app\n')
  })
})

describe('the small rules', () => {
  it('reads ship.json, and says what it does not understand', () => {
    expect(settingsFrom(null)).toMatchObject({ reviews: ['fresh'], quietMinutes: 10 })
    for (const wrong of ['[]', '{"review":[]}', '{"reviews":[]}', '{"reviews":["a","a"]}', '{"quietMinutes":"10"}', '{"check":""}']) expect(() => settingsFrom(wrong)).toThrow('ship.json')
  })
  it('lets a first review stand on a part of what ships, and the last only on the whole of it', () => {
    const order = ['a', 'b', 'c']
    const isIn = (one: { app: string }, other: { app: string }) => order.indexOf(one.app) <= order.indexOf(other.app)
    const about = (work: string, last: string) => missingReviews({ reviews: ['work', 'last'], version: { app: 'c' }, installed: { app: 'a' }, isIn, passes: [{ review: 'work', version: { app: work }, session: '1' }, { review: 'last', version: { app: last }, session: '2' }] }).missing
    expect([about('b', 'c'), about('b', 'b'), about('a', 'c')]).toEqual([[], ['last'], ['work']])
  })
  it('takes only a clear last word of a review for a pass', () => {
    expect(['fine\n\n**PASS**', 'x\nCHANGES NEEDED', 'I would PASS this', ''].map(verdictIn)).toEqual([true, false, null, null])
  })
  it('knows the app from its helpers and from commands that run the same program', () => {
    expect(runsOf('/A/T.app', [' 1 /A/T.app/Contents/MacOS/T', '2 /A/T.app/Contents/MacOS/T /x/ship.mjs make', '3 /A/T.app/Contents/Frameworks/H --type=gpu-process'])).toEqual([1])
  })
  it('ends the app in a switch, and neither itself nor a command that runs in the same program', () => {
    const script = readFileSync(join(__dirname, '../../scripts/checkpoint-ship.sh'), 'utf8')
    const pids = /^app_pids\(\) \{[\s\S]*?^\}/m.exec(script)![0]
    const lines = ['/A/T.app/Contents/MacOS/T', '/A/T.app/Contents/MacOS/T /x/bin/ship.mjs switch', '/A/T.app/Contents/MacOS/T /x/thinkspc-runner.mjs', '/A/T.app/Contents/MacOS/T --type=renderer']
    const said = execFileSync('/bin/bash', ['-c', `APP_NAMES=(T); pgrep() { echo 0 1 2 3; }; LINES_=("$@"); ps() { echo "\${LINES_[$4]}"; }\n${pids}\napp_pids`, 'x', ...lines], { encoding: 'utf8' })
    expect(said.trim().split('\n')).toEqual(['0', '3'])
  })
  it('leaves no word of a command out in silence', () => {
    expect(wordsOf(['work', '--as', 'me'], { as: 1 })).toEqual({ words: ['work'], named: { as: 'me' } })
    expect(() => wordsOf(['--as'], { as: 1 })).toThrow('needs a word')
    expect(() => wordsOf(['--no'], { as: 1 })).toThrow('no flag')
  })
  it('stops at a record it cannot read, instead of taking it for nothing', () => {
    put(join(record.place, 'held.json'), '{"why"')
    expect(() => record.read('held')).toThrow('cannot be read')
  })
  it('writes a job that macOS can read, whatever the app is called', () => {
    const file = join(root, 'job.plist')
    writeFileSync(file, jobFile({ app: '/Applications/You & Me.app', place: root, path: '/bin' }))
    if (process.platform === 'darwin') expect(execFileSync('/usr/bin/plutil', ['-lint', file], { encoding: 'utf8' })).toContain('OK')
    expect(readFileSync(file, 'utf8')).toContain('MacOS/You &amp; Me</string>')
  })
})
