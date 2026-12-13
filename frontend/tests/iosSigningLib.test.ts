// ios-signing-lib.sh: which profile works on which device. `security` is a stub
// that prints the fixture, so nothing here touches a keychain or Apple.
import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'

const LIB = resolve(__dirname, '../../scripts/ios-signing-lib.sh')
const BUNDLE = 'com.example.app'
const DAY = 86_400_000

let home: string
const at = (...parts: string[]) => join(home, ...parts)

function profile(path: string, daysLeft: number, device: string) {
  const expires = new Date(Date.now() + daysLeft * DAY).toISOString().replace(/\.\d+Z$/, 'Z')
  writeFileSync(path, `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>Entitlements</key><dict><key>application-identifier</key><string>TEAM.${BUNDLE}</string></dict>
<key>ExpirationDate</key><date>${expires}</date>
<key>ProvisionedDevices</key><array><string>${device}</string></array>
</dict></plist>`)
}

const sh = (script: string) => execFileSync('/bin/bash', ['-c', `set -euo pipefail; . "${LIB}"; ${script}`], {
  encoding: 'utf8',
  env: {
    HOME: home,
    PATH: `${at('bin')}:/usr/bin:/bin`,
    TS_IOS_PROFILE_DIR: at('cache'),
    TS_IOS_DEVICE_PROFILE_DIR: at('kept'),
  },
}).trim()

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'ios-signing-'))
  for (const dir of ['bin', 'cache', 'App.app']) mkdirSync(at(dir))
  writeFileSync(at('bin/security'), '#!/bin/bash\ncat "${@: -1}"\n')
  chmodSync(at('bin/security'), 0o755)
})
afterEach(() => rmSync(home, { recursive: true, force: true }))

it('still has the iPad’s profile after Xcode mints one for the phone alone', () => {
  profile(at('cache/a.mobileprovision'), 6, 'PAD')
  sh(`keep_profile ${BUNDLE} PAD "${at('App.app')}"`)

  rmSync(at('cache/a.mobileprovision'))
  profile(at('cache/b.mobileprovision'), 7, 'PHONE')
  profile(at('App.app/embedded.mobileprovision'), 7, 'PHONE')

  expect(sh(`good_until "${at('App.app/embedded.mobileprovision')}" PAD`)).toBe('0')
  expect(sh(`best_profile ${BUNDLE} PAD "${at('App.app')}"`)).toBe(at(`kept/PAD-${BUNDLE}.mobileprovision`))
  expect(sh(`best_profile ${BUNDLE} WATCH "${at('App.app')}"`)).toBe('')
})

it('replaces a kept profile with a longer-lived one', () => {
  profile(at('cache/a.mobileprovision'), 2, 'PAD')
  sh(`keep_profile ${BUNDLE} PAD "${at('App.app')}"`)
  const before = Number(sh(`good_until "${at(`kept/PAD-${BUNDLE}.mobileprovision`)}" PAD`))
  profile(at('cache/a.mobileprovision'), 7, 'PAD')
  sh(`keep_profile ${BUNDLE} PAD "${at('App.app')}"`)
  expect(Number(sh(`good_until "${at(`kept/PAD-${BUNDLE}.mobileprovision`)}" PAD`))).toBeGreaterThan(before)
})
