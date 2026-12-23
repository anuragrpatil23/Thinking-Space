// The walls around the hidden test copy of the desktop app (`npm run look:app`).
//
// macOS's own sandbox holds the whole process tree, so this does not rest on knowing every call
// main makes: no program can be started but the copy itself, nothing outside its own temporary
// folder can be written, the person's home folder cannot be read, only this computer can be
// reached, and the Keychain, notifications, app registration, the clipboard and other apps are
// out of reach. `proveWalls` tries each of these with a harmless act before the app is started.
import { spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const q = (path) => JSON.stringify(path)

export function sandboxProfile({ room, copy, readable }) {
  return `(version 1)
(allow default)
(deny process-exec*)
(allow process-exec* (subpath ${q(copy)}))
(deny file-write*)
(allow file-write* (subpath ${q(room)}) (subpath "/dev"))
(deny file-read-data (subpath ${q(homedir())}) (subpath "/Volumes"))
(allow file-read-data file-map-executable (subpath ${q(room)}) (subpath ${q(copy)}) ${readable.map((path) => `(subpath ${q(path)})`).join(' ')})
(deny network*)
(allow network-bind network-inbound (local ip "localhost:*"))
(allow network-outbound (remote ip "localhost:*"))
(allow network* (subpath ${q(room)}))
(deny appleevent-send)
(deny user-preference-write)
(deny job-creation)
(deny mach-lookup
  (global-name "com.apple.SecurityServer")
  (global-name "com.apple.securityd.xpc")
  (global-name "com.apple.security.agent")
  (global-name "com.apple.coreservices.quarantine-resolver")
  (global-name "com.apple.lsd.open")
  (global-name "com.apple.lsd.openurl")
  (global-name "com.apple.lsd.modifydb")
  (global-name "com.apple.pasteboard.1")
  (global-name-regex #"^com\\.apple\\.usernotifications")
  (global-name-regex #"^com\\.apple\\.notificationcenter")
  (global-name-regex #"^com\\.apple\\.audio")
  (global-name-regex #"^com\\.apple\\.cookied"))
`
}

// Each act is harmless even if the wall were missing: /usr/bin/true does nothing, the file is an
// empty one in the shared temporary folder, the listing is thrown away, and 192.0.2.1 is an
// address set aside for examples, where nobody answers.
const PROBE = `
const fs = require('fs'), net = require('net'), cp = require('child_process'), os = require('os'), path = require('path')
const out = {}
const act = (name, run) => { try { run(); out[name] = 'OPEN' } catch (e) { out[name] = e.code || String(e) } }
act('start a program', () => { const r = cp.spawnSync('/usr/bin/true'); if (r.error) throw r.error; if (r.status !== 0) throw new Error('refused') })
act('write outside', () => { const f = process.env.PROBE_OUTSIDE; fs.writeFileSync(f, ''); fs.unlinkSync(f) })
act('read the home folder', () => { fs.readdirSync(process.env.PROBE_HOME) })
act('write inside', () => { fs.writeFileSync(path.join(process.env.TMPDIR, 'probe'), 'x') })
const s = net.connect({ host: '192.0.2.1', port: 9 })
const end = (v) => { out['reach the network'] = v; console.log(JSON.stringify(out)); process.exit(0) }
s.on('connect', () => end('OPEN')); s.on('error', (e) => end(e.code)); setTimeout(() => end('OPEN'), 3000)
`

/** Tries the walls. Throws, and the app is never started, if one is missing. */
export function proveWalls({ profile, binary, room, env }) {
  const probe = join(room, 'probe.cjs')
  writeFileSync(probe, PROBE)
  const run = spawnSync('/usr/bin/sandbox-exec', ['-f', profile, binary, probe], {
    env: { ...env, ELECTRON_RUN_AS_NODE: '1', PROBE_HOME: homedir(), PROBE_OUTSIDE: `/private/tmp/look-app-probe-${process.pid}` },
    encoding: 'utf8',
    timeout: 20_000,
  })
  let found
  try { found = JSON.parse(run.stdout.trim().split('\n').pop()) } catch { throw new Error(`The walls could not be tried: ${run.stderr || run.error || run.stdout}`) }
  const { 'write inside': inside, ...walls } = found
  const open = Object.entries(walls).filter(([, result]) => !/^(EPERM|EACCES)$/.test(result))
  if (open.length) throw new Error(`NOT STARTED: the test copy could still ${open.map(([name, result]) => `${name} (${result})`).join(', ')}.`)
  if (inside !== 'OPEN') throw new Error(`The test copy cannot write its own folder (${inside}).`)
  return Object.keys(walls)
}
