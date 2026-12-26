// ⚠ SECURITY-CRITICAL: part of the ship tool, which decides what goes into the installed app, and brings its own copy up to date.
// For user-requested changes: explain the risk in plain language and get an explicit yes first (docs/contracts/SECURITY.md).
// What this Mac knows: the app that is installed and whether it runs, whether somebody is here, crashes and new errors. No rules.

import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'

const HOME = homedir()
const REPORTS = join(HOME, 'Library/Logs/DiagnosticReports')
/** MB a kind of process may take before it is worth a look. */
const MUCH = { main: 500, renderer: 1000 }

/** What it says; nothing when it fails or does not answer: a look that hangs would be the last one. */
const out = (program, words, timeout = 30_000) => { try { return execFileSync(program, words, { encoding: 'utf8', timeout, stdio: ['ignore', 'pipe', 'ignore'] }).trim() } catch { return '' } }
export const sleep = ms => new Promise(done => setTimeout(done, ms))

/** The version an app was built from, by its own words: `<commit> <when> <folder>:<commit>,…` (checkpoint-ship.sh); null for one that does not say it all. */
export function versionInStamp(text) {
  const [app, , inside] = text.trim().split(/\s+/)
  if (!app || !inside) return null
  return { app, ...Object.fromEntries(inside === 'none' ? [] : inside.split(',').map(one => one.split(':'))) }
}
export const stampOf = (app) => { try { return readFileSync(join(app, 'Contents/Resources/local-build'), 'utf8').trim() } catch { return '' } }

/** The installed app: of this name, or the one the record names (its name may have changed since). */
export const installedApp = (name, before) => [`/Applications/${name}.app`, join(HOME, 'Applications', `${name}.app`), before].find(app => app && existsSync(app)) ?? null

/** The app itself, by its process numbers: not its helpers, and not a thinkspc command or a job of ours, which run the same program. */
export function runsOf(app, lines = out('/bin/ps', ['-axo', 'pid=,command=']).split('\n')) {
  return lines.filter(line => line.includes(`${app}/Contents/MacOS/`) && !line.includes('.mjs') && !line.includes('--type=')).map(line => Number(line.trim().split(/\s+/)[0]))
}

export function idleMs() {
  const found = /"HIDIdleTime" = (\d+)/.exec(out('/usr/sbin/ioreg', ['-c', 'IOHIDSystem', '-d', '4']))
  return found ? Number(found[1]) / 1e6 : 0
}
export const isOnPower = () => out('/usr/bin/pmset', ['-g', 'batt']).includes('AC Power')
export const open = (app, { behind = false } = {}) => { out('/usr/bin/open', [...(behind ? ['-g'] : []), app]) }

/** As with ⌘Q, so that it saves what is open. False: it did not quit. */
export async function quit(app) {
  const id = out('/usr/bin/plutil', ['-extract', 'CFBundleIdentifier', 'raw', '-o', '-', join(app, 'Contents/Info.plist')])
  if (runsOf(app).length && id) out('/usr/bin/osascript', ['-e', `tell application id "${id}" to quit`], 60_000)
  for (let turn = 0; turn < 60 && runsOf(app).length; turn += 1) await sleep(500)
  return !runsOf(app).length
}

/** Only for one that is broken and does not quit: there is nothing to wait for. */
export function endByForce(app) { for (const pid of runsOf(app)) { try { process.kill(pid, 'SIGKILL') } catch { /* gone */ } } }

/** The copy from before, copied beside first and then renamed, so that there is never no app. False when it is not that one. */
export function putBack({ app, before, stamp }) {
  const backup = join(HOME, '.thinking-space/backup', basename(before))
  if (!stamp || stampOf(backup) !== stamp) return false
  const beside = before.replace(/\.app$/, '.incoming.app')
  const broken = app.replace(/\.app$/, '.previous.app')
  for (const left of [beside, broken]) rmSync(left, { recursive: true, force: true })
  if (spawnSync('/usr/bin/ditto', [backup, beside]).status !== 0) { rmSync(beside, { recursive: true, force: true }); return false }
  if (existsSync(app)) renameSync(app, broken)
  renameSync(beside, before)
  rmSync(broken, { recursive: true, force: true })
  return true
}

const logsOf = app => join(HOME, 'Library/Logs', basename(app, '.app'))
const filesIn = (folder, isOne) => { try { return readdirSync(folder).filter(isOne) } catch { return [] } }

export function troubleOf(app) {
  const logs = logsOf(app)
  const lines = filesIn(logs, name => /^errors-.*\.txt$/.test(name)).sort().slice(-2).flatMap(name => readFileSync(join(logs, name), 'utf8').split('\n')).filter(line => line.trim())
  const crashes = [...filesIn(logs, name => /^crash-.*\.txt$/.test(name)), ...filesIn(REPORTS, name => name.startsWith(basename(app, '.app')) && name.endsWith('.ips'))]
  return { lines, crashes }
}

/** The app writes down its own start and takes it away when it is quit. `none`: it was quit, which is no fault. */
export function startOf(app, since) {
  let run
  try { run = JSON.parse(readFileSync(join(logsOf(app), 'last-run.json'), 'utf8')) } catch { return 'none' }
  return runsOf(app).includes(run.pid) && new Date(run.startedAt).getTime() > since ? 'this' : 'another'
}

/** MB of each kind of process of the app. */
export function memoryOf(app) {
  const found = {}
  for (const line of out('/bin/ps', ['-axo', 'pid=,command=']).split('\n')) {
    if (!line.includes(`${app}/Contents/`) || line.includes('.mjs')) continue
    const kind = /--type=([a-z-]+)/.exec(line)?.[1] ?? 'main'
    const size = /phys_footprint: ([\d.]+) (KB|MB|GB)/.exec(out('/usr/bin/footprint', ['-p', line.trim().split(/\s+/)[0]]))
    if (size) found[kind] = Math.round((found[kind] ?? 0) + Number(size[1]) * { KB: 0.001, MB: 1, GB: 1000 }[size[2]])
  }
  return found
}
export const tooMuchIn = memory => Object.entries(MUCH).filter(([kind, most]) => (memory[kind] ?? 0) > most).map(([kind]) => `${kind} takes ${memory[kind]} MB`)

export const notify = (text) => { out('/usr/bin/osascript', ['-e', 'on run argv', '-e', 'display notification (item 1 of argv) with title "Thinking Space"', '-e', 'end run', text]) }

/** Runs it with everything it says in a file; its exit code. The person's own programs go first. */
export function runInto(file, command, words, { cwd, env = {} } = {}) {
  mkdirSync(dirname(file), { recursive: true })
  const log = openSync(file, 'w')
  return new Promise((done) => {
    const child = spawn('/usr/bin/nice', ['-n', '5', command, ...words], { cwd, env: { ...process.env, ...env }, stdio: ['ignore', log, log] })
    child.once('error', () => done(127))
    child.once('exit', code => done(code ?? 1))
  }).finally(() => closeSync(log))
}
