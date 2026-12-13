// ios-auto-renew.sh against a fake Mac: stub `ioreg`, `xcrun` and `security` on
// PATH and a throwaway HOME, so nothing here reaches Apple, a device or Telegram.
//
// The rule that matters: xcodebuild must never sign while the Mac is locked.
// Xcode 27 answers that by deleting the signed-in Apple ID, which is how a job
// meant to keep the apps alive kept killing them.
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const SCRIPT = resolve(__dirname, '../../scripts/ios-auto-renew.sh')
const BUNDLE = 'com.example.app'
const PHONE = 'PHONE-UDID'
const PAD = 'PAD-UDID'
const DAY = 86400

let home: string
let bin: string
const at = (...parts: string[]) => join(home, ...parts)

function exe(path: string, body: string) {
  writeFileSync(path, `#!/bin/bash\n${body}\n`)
  chmodSync(path, 0o755)
}

function profile(path: string, daysLeft: number, devices: string[]) {
  const expires = new Date(Date.now() + daysLeft * DAY * 1000).toISOString().replace(/\.\d+Z$/, 'Z')
  writeFileSync(path, `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>TeamIdentifier</key><array><string>TEAM</string></array>
<key>Entitlements</key><dict><key>application-identifier</key><string>TEAM.${BUNDLE}</string></dict>
<key>ExpirationDate</key><date>${expires}</date>
<key>ProvisionedDevices</key><array>${devices.map((d) => `<string>${d}</string>`).join('')}</array>
</dict></plist>`)
}

function mac({ locked = false, idleSeconds = 5 }) {
  exe(join(bin, 'ioreg'), `case "$*" in
  *IOHIDSystem*) echo '  "HIDIdleTime" = ${idleSeconds}000000000' ;;
  *) echo '  "IOConsoleLocked" = ${locked ? 'Yes' : 'No'}' ;;
esac`)
}

/** The natural state: on this network and locked. `refuses` = restarted, not unlocked since. */
function devices(reachable: string[], refuses: string[] = []) {
  const json = JSON.stringify({ result: { devices: [PHONE, PAD].map((udid) => ({
    hardwareProperties: { udid },
    deviceProperties: { name: udid },
    connectionProperties: { tunnelState: reachable.includes(udid) ? 'disconnected' : 'unavailable' },
  })) } })
  exe(join(bin, 'xcrun'), `case "$*" in
  *"list devices"*) while [ $# -gt 0 ]; do [ "$1" = --json-output ] && echo '${json}' > "$2"; shift; done ;;
  *lockState*) echo "passcodeRequired: true" ;;
  *"install app"*) case "$*" in ${refuses.map((u) => `*${u}*) echo "ERROR: the device was still locked"; exit 1 ;;`).join(' ')} esac
    echo "$*" >> "${at('installs')}" ;;
esac`)
}

/** Xcode mints a profile for the one device it was asked about, as it really does. */
const buildPerDevice = () => exe(at('build.sh'), `echo "$TS_IOS_DEVICE" >> "${at('built')}"
rm -f "${at('profiles')}"/*; cp "${at('fresh')}-$TS_IOS_DEVICE" "${at('profiles/new.mobileprovision')}"
cp "${at('fresh')}-$TS_IOS_DEVICE" "${at('App.app/embedded.mobileprovision')}"`)

const run = () => execFileSync('/bin/bash', [SCRIPT], {
  encoding: 'utf8',
  env: {
    HOME: home,
    PATH: `${bin}:/usr/bin:/bin:/usr/sbin:/sbin`,
    TS_IOS_BUNDLE_ID: BUNDLE,
    TS_IOS_PROFILE_DIR: at('profiles'),
  },
})
const builds = () => (existsSync(at('built')) ? readFileSync(at('built'), 'utf8').trim().split('\n') : [])
const installs = () => (existsSync(at('installs')) ? readFileSync(at('installs'), 'utf8') : '')

describe.skipIf(process.platform !== 'darwin')('ios-auto-renew', () => {
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'ios-renew-'))
    bin = at('bin')
    for (const dir of ['bin', 'profiles', 'App.app', '.thinking-space']) mkdirSync(at(dir))
    exe(join(bin, 'security'), 'cat "${@: -1}"')
    exe(join(bin, 'codesign'), `case "$*" in
  *-dvv*) echo "Authority=Apple Development: test" >&2 ;;
  *"-d --entitlements"*) echo '<plist/>' > "$3" ;;
esac`)
    exe(join(bin, 'caffeinate'), 'shift; exec "$@"')
    buildPerDevice()
    writeFileSync(at('.thinking-space/ios-auto-renew.json'), JSON.stringify({
      apps: [{ bundle: BUNDLE, cmd: [at('build.sh')], app: at('App.app'), devices: [PHONE, PAD] }],
    }))
    profile(at(`fresh-${PHONE}`), 7, [PHONE])
    profile(at(`fresh-${PAD}`), 7, [PAD])
    profile(at('profiles/old.mobileprovision'), 2.5, [PHONE, PAD])
    profile(at('App.app/embedded.mobileprovision'), 2.5, [PHONE, PAD])
    mac({})
    devices([PHONE, PAD])
  })
  afterEach(() => rmSync(home, { recursive: true, force: true }))

  it('renews two locked devices, each with its own one-device profile, then rests', () => {
    const out = run()
    expect(out).toContain(`${PHONE}: ✓ installed`)
    expect(out).toContain(`${PAD}: ✓ installed`)
    expect(builds()).toEqual([PHONE, PAD])
    expect(run().match(/ok — good until/g)).toHaveLength(2)
    expect(builds()).toHaveLength(2)
  })

  it('never signs while the Mac is locked', () => {
    mac({ locked: true })
    expect(run()).toContain('the Mac is locked')
    expect(builds()).toEqual([])
    expect(existsSync(at('profiles/old.mobileprovision'))).toBe(true)
  })

  it('never signs when nobody is at the Mac (a dark wake is not locked yet)', () => {
    mac({ idleSeconds: 3000 })
    expect(run()).toContain('nobody is at the Mac')
    expect(builds()).toEqual([])
  })

  it('a device that cannot take the app holds up neither the other nor itself', () => {
    devices([PHONE, PAD], [PAD])
    const out = run()
    expect(out).toContain(`${PHONE}: ✓ installed`)
    expect(out).toContain('unlock it once')
    // Later, with the Mac locked: the copy already signed goes on, with no build.
    mac({ locked: true })
    devices([PHONE, PAD])
    expect(run()).toContain(`${PAD}: ✓ installed`)
    expect(builds()).toEqual([PHONE, PAD])
    expect(installs().match(/PHONE-UDID/g)?.length).toBeGreaterThan(0)
    expect(installs().trim().split('\n')).toHaveLength(2)
  })

  it('a device that is away is built for, and waits', () => {
    devices([PHONE])
    expect(run()).toContain('not on this network')
    expect(installs()).not.toContain(PAD)
  })

  it('uses a profile an open Xcode window minted even when the build itself fails', () => {
    exe(at('build.sh'), `cp "${at('fresh')}-$TS_IOS_DEVICE" "${at('profiles')}/$TS_IOS_DEVICE.mobileprovision"; echo "error: No Accounts"; exit 65`)
    expect(run().match(/✓ installed/g)).toHaveLength(2)
  })

  it('does not hammer a failing build', () => {
    exe(at('build.sh'), `echo "$TS_IOS_DEVICE" >> "${at('built')}"; echo "error: No Accounts"; exit 65`)
    expect(run()).toContain('Xcode is signed out')
    expect(run()).toContain('failed less than 3 hours ago')
    expect(builds()).toEqual([PHONE, PAD])
    expect(existsSync(at('profiles/old.mobileprovision'))).toBe(true)
  })
})
