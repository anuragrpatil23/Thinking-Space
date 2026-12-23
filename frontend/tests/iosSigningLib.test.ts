// ios-signing-lib.sh: which profile works on which device. `security` is a stub
// that prints the fixture, so nothing here touches a keychain or Apple.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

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

describe('signing on a locked Mac, without Xcode’s account', () => {
  const CERT = Buffer.from('a certificate')
  const ID = createHash('sha1').update(CERT).digest('hex').toUpperCase()
  const signed = () => (existsSync(at('signed')) ? readFileSync(at('signed'), 'utf8').trim().split('\n') : [])
  const sign = () => sh(`sign_unsigned "${at('App.app')}" "${at('pass')}" && echo signed || echo refused`)

  beforeEach(() => {
    writeFileSync(at('pass'), `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>DeveloperCertificates</key><array><data>${CERT.toString('base64')}</data></array>
<key>Entitlements</key><dict>
<key>application-identifier</key><string>TEAM.${BUNDLE}</string>
<key>keychain-access-groups</key><array><string>TEAM.*</string></array></dict>
</dict></plist>`)
    mkdirSync(at('App.app/Frameworks/Part.framework'), { recursive: true })
    writeFileSync(at('bin/security'), `#!/bin/bash\ncase "$1" in find-identity) echo '1) ${ID} "Apple Development: test"' ;; *) cat "\${@: -1}" ;; esac\n`)
    writeFileSync(at('bin/codesign'), `#!/bin/bash
echo "$*" >> "${at('signed')}"
while [ $# -gt 0 ]; do [ "$1" = --entitlements ] && cp "$2" "${at('entitlements')}"; shift; done; exit 0\n`)
    for (const stub of ['security', 'codesign']) chmodSync(at('bin', stub), 0o755)
  })

  it('signs the parts, then the app, with the profile’s own certificate and rights', () => {
    expect(sign()).toBe('signed')
    expect(signed().map(line => line.split('/').pop())).toEqual(['Part.framework', 'App.app', 'App.app'])
    expect(signed()[1]).toContain(`--sign ${ID}`)
    expect(readFileSync(at('App.app/embedded.mobileprovision'))).toEqual(readFileSync(at('pass')))
    const rights = readFileSync(at('entitlements'), 'utf8')
    expect(rights).toContain(`TEAM.${BUNDLE}`)
    expect(rights).not.toContain('keychain-access-groups')
    // The next build still has it inside, and that can be the best one there is
    expect(sh(`sign_unsigned "${at('App.app')}" "${at('App.app/embedded.mobileprovision')}" && echo signed`)).toBe('signed')
  })

  it('refuses without that certificate on this Mac, and for an app with extensions', () => {
    writeFileSync(at('bin/security'), '#!/bin/bash\ncase "$1" in find-identity) echo "0 valid identities found" ;; *) cat "${@: -1}" ;; esac\n')
    expect(sign()).toBe('refused')
    mkdirSync(at('App.app/PlugIns'))
    expect(sign()).toBe('refused')
    expect(signed()).toEqual([])
  })

  it('the ship asks for the account in one place, which a locked Mac replaces', () => {
    const ship = readFileSync(resolve(__dirname, '../../scripts/checkpoint-ship-ios.sh'), 'utf8').split('\n').filter(line => !line.trim().startsWith('#')).join('\n')
    expect(ship.match(/-allowProvisioningUpdates/g)).toHaveLength(1)
    expect(ship).toContain('SIGNING=(-allowProvisioningUpdates)\n[ $WITHOUT_ACCOUNT = 0 ] || SIGNING=(CODE_SIGNING_ALLOWED=NO)')
  })
})
