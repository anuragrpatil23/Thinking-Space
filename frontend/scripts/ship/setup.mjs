// ⚠ SECURITY-CRITICAL: part of the ship tool, which decides what goes into the installed app, and brings its own copy up to date.
// For user-requested changes: explain the risk in plain language and get an explicit yes first (docs/contracts/SECURITY.md).
// `ship setup`: the two jobs, which macOS starts every five minutes and whenever something is asked of them. They are run by the
// installed app's own program (as every schedule of the app is), so they may read what the app may read and change the app in its
// place. The tool runs from a copy: the checkout may stand on any branch, and a ship brings the copy up to date.

import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'

const LABELS = { make: 'com.thinkingspace.ship.make', switch: 'com.thinkingspace.ship.switch' }
const EVERY_SECONDS = 300
const AGENTS = join(homedir(), 'Library/LaunchAgents')

const escape = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export function jobFile({ job, app, place, path }) {
  const program = [join(app, 'Contents/MacOS', basename(app, '.app')), join(place, 'bin/ship.mjs'), job]
  const text = one => `<string>${escape(one)}</string>`
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key>${text(LABELS[job])}
  <key>ProgramArguments</key><array>${program.map(text).join('')}</array>
  <key>EnvironmentVariables</key><dict><key>ELECTRON_RUN_AS_NODE</key>${text('1')}<key>PATH</key>${text(path)}</dict>
  <key>WorkingDirectory</key>${text(place)}
  <key>StartInterval</key><integer>${EVERY_SECONDS}</integer>
  <key>WatchPaths</key><array>${text(join(place, 'asks'))}</array>
  <key>StandardOutPath</key>${text(join(place, `${job}.out`))}
  <key>StandardErrorPath</key>${text(join(place, `${job}.out`))}
</dict></plist>
`
}

const launchctl = (...words) => { try { execFileSync('/bin/launchctl', words, { stdio: 'ignore' }); return true } catch { return false } }
const domain = () => `gui/${process.getuid()}`
const stop = label => launchctl('bootout', `${domain()}/${label}`)

export function takeAway(record) {
  for (const label of Object.values(LABELS)) { stop(label); rmSync(join(AGENTS, `${label}.plist`), { force: true }) }
  rmSync(join(record.place, 'bin'), { recursive: true, force: true })
}

export async function setUp({ record, checkout, app, mode }) {
  record.write('setup', { checkout, mode })
  mkdirSync(join(record.place, 'asks'), { recursive: true })
  mkdirSync(AGENTS, { recursive: true })
  cpSync(import.meta.dirname, join(record.place, 'bin'), { recursive: true })
  const path = [...new Set([dirname(execFileSync('/usr/bin/which', ['node'], { encoding: 'utf8' }).trim()), join(homedir(), '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin', '/usr/sbin', '/sbin'])].join(':')
  for (const [job, label] of Object.entries(LABELS)) {
    const file = join(AGENTS, `${label}.plist`)
    writeFileSync(file, jobFile({ job, app, place: record.place, path }))
    stop(label)
    // The one before needs a moment to be gone.
    let isOn = false
    for (let turn = 0; turn < 10 && !isOn; turn += 1) { await new Promise(done => setTimeout(done, 500)); isOn = launchctl('bootstrap', domain(), file) }
    if (!isOn) throw new Error(`macOS did not take the job ${label}: launchctl bootstrap ${domain()} "${file}"`)
  }
}
