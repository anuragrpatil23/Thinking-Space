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

const run = (...args: string[]) => execFileSync('/bin/bash', [SCRIPT, ...args], {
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
    expect(JSON.parse(readFileSync(at('.thinking-space/ios-auto-renew-state.json'), 'utf8'))).toMatchObject({ [BUNDLE]: { app: 'Thinking Space' } })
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

  it('sends nothing when all went well, and one word when what it complained of works again', () => {
    writeFileSync(at('.thinking-space/secrets.json'), JSON.stringify({ telegram: { bot_token: 'made-up', chat_id: '1' } }))
    exe(join(bin, 'curl'), `echo "$*" >> "${at('told')}"; echo '{"ok":true}'`)
    const told = () => (existsSync(at('told')) ? readFileSync(at('told'), 'utf8') : '')
    run()
    expect(told()).toBe('')
    // Due again, and Xcode is signed out: said once.
    holds('1', 1)
    for (const kept of ['.thinking-space/ios-ready', '.thinking-space/ios-device-profiles', 'profiles']) rmSync(at(kept), { recursive: true, force: true })
    mkdirSync(at('profiles'))
    profile(at('App.app/embedded.mobileprovision'), 2.5, [PHONE, PAD])
    exe(at('build.sh'), 'echo "error: No Accounts"; exit 65')
    run()
    run()
    expect(told().match(/signed out/g)).toHaveLength(2) // the phone and the pad, in one message
    // Signed in again: the three hours of rest are over.
    const state = at('.thinking-space/ios-auto-renew-state.json')
    writeFileSync(state, readFileSync(state, 'utf8').replace(/("failed:[^"]*"): *"?\d+"?/g, '$1:"0"'))
    buildPerDevice()
    run()
    expect(told().match(/works again/g)).toHaveLength(2)
    const before = told()
    run()
    expect(told()).toBe(before)
  })

  it('writes down for Settings what each device waits for and since when, a line only when that changes, and tries again when asked', () => {
    exe(at('build.sh'), `echo "$TS_IOS_DEVICE" >> "${at('built')}"; echo "error: No Accounts"; exit 65`)
    const kept = () => (JSON.parse(readFileSync(at('.thinking-space/ios-auto-renew-state.json'), 'utf8')) as Record<string, Record<string, string>>)[BUNDLE]
    const notes = () => readFileSync(at('.thinking-space/logs/this-mac/ios-renew.log'), 'utf8').trim().split('\n')
    run()
    expect(kept()[`says:${PHONE}`]).toBe('✗ Xcode is signed out (Xcode ▸ Settings ▸ Accounts)')
    const since = kept()[`bad:${PHONE}`]
    expect(Number(since)).toBeGreaterThan(1e9)
    run()
    expect(kept()).toMatchObject({ [`says:${PHONE}`]: '✗ Xcode is signed out (Xcode ▸ Settings ▸ Accounts)', [`bad:${PHONE}`]: since })
    const before = notes().length
    run()
    expect(notes()).toHaveLength(before)
    expect(notes()[0]).toMatch(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d .+: building$/)
    expect(builds()).toHaveLength(2)
    mkdirSync(at('.thinking-space/this-mac'), { recursive: true })
    writeFileSync(at('.thinking-space/this-mac/renew-now'), '')
    buildPerDevice()
    run()
    expect(builds()).toHaveLength(4)
    expect(existsSync(at('.thinking-space/this-mac/renew-now'))).toBe(false)
    expect(kept()[`says:${PHONE}`]).toContain('✓ installed')
    expect(kept()).toMatchObject({ app: 'Thinking Space', [`bad:${PHONE}`]: '0' })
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

  /** An app folder with this build number, signed for these devices. */
  function app(path: string, build: string, daysLeft: number, udids: string[]) {
    mkdirSync(path, { recursive: true })
    writeFileSync(join(path, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0"><dict><key>CFBundleVersion</key><string>${build}</string></dict></plist>`)
    profile(join(path, 'embedded.mobileprovision'), daysLeft, udids)
  }
  /** Keeps the build number of every app that reaches a device. */
  function rememberBuilds() {
    const stub = readFileSync(join(bin, 'xcrun'), 'utf8')
    exe(join(bin, 'xcrun'), stub.replace('#!/bin/bash\n', '').replace(`echo "$*" >>`, `/usr/bin/plutil -extract CFBundleVersion raw -o - "\${@: -1}/Info.plist" >> "${at('landed')}"; echo "$*" >>`))
  }
  const landed = () => (existsSync(at('landed')) ? readFileSync(at('landed'), 'utf8').trim().split('\n') : [])
  const holds = (build: string, daysLeft: number) => writeFileSync(at('.thinking-space/ios-auto-renew-state.json'), JSON.stringify({ [BUNDLE]: Object.fromEntries(
    [PHONE, PAD].flatMap(udid => [[`device:${udid}`, String(Math.floor(Date.now() / 1000 + daysLeft * DAY))], [`build:${udid}`, build]])) }))

  it('renews with the app that was shipped, not with what an old checkout builds', () => {
    rememberBuilds()
    app(at('App.app'), '20261201.0900', 2.5, [PHONE, PAD])
    app(at('.thinking-space/ios-shipped', BUNDLE, 'App.app'), '20261223.0900', 2.5, [PHONE])
    expect(run().match(/✓ installed/g)).toHaveLength(2)
    expect(landed()).toEqual(['20261223.0900', '20261223.0900'])
  })

  it('installs a ship that found the device away, on a locked Mac, once', () => {
    rememberBuilds()
    mac({ locked: true })
    holds('20261220.0900', 6)
    app(at('.thinking-space/ios-ready', BUNDLE, PAD, 'App.app'), '20261223.0900', 6, [PAD])
    devices([PHONE]); rememberBuilds()
    expect(run()).toContain('not on this network')
    devices([PHONE, PAD]); rememberBuilds()
    expect(run()).toContain(`${PAD}: ✓ installed`)
    expect(run()).not.toContain('✓ installed')
    expect(landed()).toEqual(['20261223.0900'])
    expect(builds()).toEqual([])
  })

  it('never puts an older waiting copy over a newer one', () => {
    rememberBuilds()
    holds('20261223.0900', 6)
    app(at('.thinking-space/ios-ready', BUNDLE, PAD, 'App.app'), '20261220.0900', 6, [PAD])
    expect(run()).not.toContain('✓ installed')
    expect(landed()).toEqual([])
  })

  it('an app’s own build script says what it installed: that comes back, and an older waiting copy goes', () => {
    app(at('mine/App.app'), '1', 2.5, [PHONE])
    app(at('.thinking-space/ios-ready', BUNDLE, PHONE, 'App.app'), '1', 6, [PHONE])
    expect(run('--installed', BUNDLE, PHONE, at('mine/App.app'))).toContain('kept for renewals')
    expect(existsSync(at('.thinking-space/ios-ready', BUNDLE, PHONE))).toBe(false)
    writeFileSync(at('mine/App.app/half-done'), '')
    writeFileSync(at('App.app/half-done'), '')
    devices([PAD])
    run()
    expect(existsSync(at('.thinking-space/ios-ready', BUNDLE, PHONE, 'App.app/Info.plist'))).toBe(true)
    expect(existsSync(at('.thinking-space/ios-ready', BUNDLE, PHONE, 'App.app/half-done'))).toBe(false)
    expect(() => run('--installed', 'com.example.other', PHONE, at('mine/App.app'))).toThrow()
  })
})
