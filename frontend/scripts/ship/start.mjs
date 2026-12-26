// ⚠ SECURITY-CRITICAL: part of the ship tool, which decides what goes into the installed app, and brings its own copy up to date.
// For user-requested changes: explain the risk in plain language and get an explicit yes first (docs/contracts/SECURITY.md).
// Starts the helper (run.mjs). Nothing is installed on the Mac: macOS is asked to run it once, for as long as it has something
// to do. It is no child of the Claude that passed the change, so closing that ends nothing, and it is the same from a terminal
// and from the desktop app: it runs as Node inside the installed app's own program, with what the app may read and change.
// Its code is that of the version in the app, never of the one that is to ship: a change cannot loosen its own way in.

import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, uptime } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { git } from './repos.mjs'

const LABEL = 'com.thinkingspace.ship'
const TOOL = 'frontend/scripts/ship'

const escape = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export function jobFile({ app, place, path }) {
  const text = one => `<string>${escape(one)}</string>`
  const env = { ELECTRON_RUN_AS_NODE: '1', PATH: path, SHIP_PLACE: place }
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key>${text(LABEL)}
  <key>ProgramArguments</key><array>${[join(app, 'Contents/MacOS', basename(app, '.app')), join(place, 'bin/ship.mjs'), 'run'].map(text).join('')}</array>
  <key>EnvironmentVariables</key><dict>${Object.entries(env).map(([name, value]) => `<key>${name}</key>${text(value)}`).join('')}</dict>
  <key>WorkingDirectory</key>${text(place)}
  <key>RunAtLoad</key><true/>
  <key>ProcessType</key><string>Interactive</string>
  <key>StandardOutPath</key>${text(join(place, 'helper.out'))}
  <key>StandardErrorPath</key>${text(join(place, 'helper.out'))}
</dict></plist>
`
}

/** The helper is there: its process lives, and is from after the Mac was started. */
export function isRunning(record) {
  const running = record.read('running')
  if (!running || running.at < Date.now() - uptime() * 1000) return false
  try { process.kill(running.pid, 0); return true } catch { return false }
}

export function takeTool(checkout, commit, to) {
  const files = git(checkout, 'ls-tree', '-r', '--name-only', commit, '--', TOOL).split('\n').filter(Boolean)
  if (!files.includes(`${TOOL}/run.mjs`)) throw new Error('the app in place is from before the ship tool: ship once by hand (scripts/checkpoint-ship.sh)')
  rmSync(to, { recursive: true, force: true })
  for (const file of files) {
    const at = join(to, file.slice(TOOL.length + 1))
    mkdirSync(dirname(at), { recursive: true })
    writeFileSync(at, `${git(checkout, 'show', `${commit}:${file}`)}\n`)
  }
}

const launchctl = (...words) => { try { execFileSync('/bin/launchctl', words, { stdio: 'ignore' }); return true } catch { return false } }
const domain = () => `gui/${process.getuid()}`
const stopHelper = () => launchctl('bootout', `${domain()}/${LABEL}`)

function launch({ record, checkout, app, commit }) {
  takeTool(checkout, commit, join(record.place, 'bin'))
  const path = [...new Set([dirname(process.execPath), join(homedir(), '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin', '/usr/sbin', '/sbin'])].join(':')
  const file = join(record.place, 'helper.plist') // not in LaunchAgents: it is gone when the Mac is restarted
  writeFileSync(file, jobFile({ app, place: record.place, path }))
  stopHelper() // the last one has ended, and is still listed
  return launchctl('bootstrap', domain(), file)
}

/** Sees to it that a helper heard: one that runs, or a new one, also when the last is just ending. */
export async function startHelper(about, { begin = launch, wait = 500, turns = 40 } = {}) {
  const { record } = about
  record.ask('make')
  for (let turn = 0; turn < turns; turn += 1) {
    if (!record.asked('make')) return
    if (turn % 10 === 0 && !isRunning(record)) begin(about)
    await new Promise(done => setTimeout(done, wait))
  }
  throw new Error(`the helper could not be started (${join(record.place, 'helper.out')}). What was passed stands: \`ship status\` tries again`)
}
