// @vitest-environment jsdom
// The helper that keeps a Mac awake with its lid closed: its own script, run on a made-up Mac, the commands that put it in
// and take it out, run on a made-up disk, and the switch. Nothing here touches this Mac's sleep, launchd or password.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { appFolderBlock, lidAwakeBlock, lidCommandsBlock, lidScriptBlock } from '../electron/src/lego_blocks/lidAwakeBlock'
import ThisMacSettingsBlock from '@/components/lego_blocks/integrations/ThisMacSettingsBlock'
import type { LidAwakeStateBlock } from '@/services/lego_blocks/units/lidAwakeTypesBlock'

const NAME = 'com.thinkingspace.lid-awake'
const made: string[] = []
afterEach(() => { cleanup(); delete (window as { electronAPI?: unknown }).electronAPI; for (const place of made.splice(0)) rmSync(place, { recursive: true, force: true }) })

const swap = (text: string, from: string, to: string) => text.split(from).join(to)

/** Its commands only write down what they were asked. */
function madeUpMac({ power = 'AC Power', asleep = '0', lid = 'Yes' } = {}) {
  const at = mkdtempSync(join(tmpdir(), 'lid-'))
  made.push(at)
  const app = join(at, 'Thinking Space.app')
  for (const folder of [app, 'bin', 'var/run', 'Library/LaunchDaemons', 'Library/PrivilegedHelperTools'].map(one => (one === app ? app : join(at, one)))) mkdirSync(folder, { recursive: true })
  const put = (name: string, text: string) => writeFileSync(join(at, name), text)
  const command = (name: string, text: string) => { put(`bin/${name}`, `#!/bin/sh\n${text}\n`); chmodSync(join(at, 'bin', name), 0o755) }
  put('power', power); put('asleep', asleep); put('lid', lid)
  command('pmset', `case "$*" in
    "-g") [ -s ${at}/asleep ] && echo " SleepDisabled $(cat ${at}/asleep)" ;;
    "-g batt") echo "Now drawing from '$(cat ${at}/power)'" ;;
    "-a disablesleep "*) echo "$3" > ${at}/asleep; echo "disablesleep $3" >> ${at}/did ;;
    *) echo "$*" >> ${at}/did ;; esac`)
  command('ioreg', `echo "  \\"AppleClamshellState\\" = $(cat ${at}/lid)"`)
  command('launchctl', `echo "launchctl $*" >> ${at}/did`)
  command('chown', `echo "chown $1" >> ${at}/did`)
  command('date', `cat ${at}/time`)
  const here = (text: string) => swap(swap(text, 'PATH=/usr/bin', `PATH=${at}/bin:/usr/bin`), '/var/run/', `${at}/var/run/`)
  const did = (text: string) => { put('did', ''); execFileSync('/bin/sh', ['-c', text], { stdio: ['ignore', 'ignore', 'inherit'] }); return readFileSync(join(at, 'did'), 'utf8').split('\n').filter(Boolean) }
  let time = 1_000_000
  return {
    at, app, put, here, did,
    has: (file: string) => existsSync(join(at, file)),
    /** The script, so many seconds after it ran last. */
    after(seconds = 10) {
      time += seconds
      put('time', String(time))
      return did(swap(here(lidScriptBlock(app)), '"/Library/', `"${at}/Library/`))
    },
  }
}

describe('the helper, every ten seconds', () => {
  it('keeps the Mac awake on the charger, and says so to macOS once', () => {
    const mac = madeUpMac()
    expect([mac.after(), mac.after()]).toEqual([['disablesleep 1'], []])
  })

  it('stays awake when the charger slips out for a moment, and sleeps after three minutes, at once with the lid shut', () => {
    const mac = madeUpMac({ asleep: '1' })
    mac.put('power', 'Battery Power')
    expect([mac.after(), mac.after(100)]).toEqual([[], []])
    mac.put('power', 'AC Power')
    expect(mac.after()).toEqual([])
    mac.put('power', 'Battery Power') // the three minutes begin again
    expect([mac.after(), mac.after(170), mac.after(10), mac.after()]).toEqual([[], [], ['disablesleep 0', 'sleepnow'], []])
  })

  it('does not put a Mac to sleep whose lid is open', () => {
    const mac = madeUpMac({ power: 'Battery Power', asleep: '1', lid: 'No' })
    expect([mac.after(), mac.after(180)]).toEqual([[], ['disablesleep 0']])
  })

  it('goes back to the usual sleep when it cannot tell, and when the clock was set back', () => {
    const blind = madeUpMac({ power: '', asleep: '' })
    expect([blind.after(), blind.after(180)]).toEqual([[], ['disablesleep 0', 'sleepnow']])
    const early = madeUpMac({ power: 'Battery Power', asleep: '1' })
    expect([early.after(), early.after(-5000), early.after(180)]).toEqual([[], [], ['disablesleep 0', 'sleepnow']])
  })

  it('outlives an update of the app, and takes itself away ten minutes after the app is gone', () => {
    const mac = madeUpMac({ asleep: '1' })
    const files = [`Library/LaunchDaemons/${NAME}.plist`, `Library/PrivilegedHelperTools/${NAME}.sh`]
    for (const file of files) mac.put(file, '')
    renameSync(mac.app, `${mac.app}.old`)
    expect([mac.after(), mac.after(60)]).toEqual([[], []])
    renameSync(`${mac.app}.old`, mac.app)
    expect(mac.after()).toEqual([])
    rmSync(mac.app, { recursive: true })
    expect([mac.after(), mac.after(590)]).toEqual([[], []])
    expect(files.map(mac.has)).toEqual([true, true])
    expect(mac.after(10)).toEqual(['disablesleep 0', 'sleepnow', `launchctl bootout system/${NAME}`])
    expect(files.map(mac.has)).toEqual([false, false])
  })
})

it('is put in for administrators only to write, and taken out whole', () => {
  const mac = madeUpMac()
  const { putIn, takeOut, script, job } = lidCommandsBlock('/Applications/Thinking Space.app', mac.at)
  // It stands between double quotes in what macOS is asked
  for (const each of [putIn, takeOut]) expect(each).not.toMatch(/["\\]/)
  expect(mac.did(mac.here(putIn))).toEqual(['chown root:wheel', 'chown root:wheel', `launchctl bootout system/${NAME}`, `launchctl bootstrap system ${job}`])
  expect(readFileSync(script, 'utf8')).toBe(lidScriptBlock('/Applications/Thinking Space.app'))
  expect([script, job].map(file => (statSync(file).mode & 0o777).toString(8))).toEqual(['755', '644'])
  expect(readFileSync(job, 'utf8')).toContain(`<string>${script}</string>`)
  expect(mac.did(mac.here(takeOut))).toEqual([`launchctl bootout system/${NAME}`, 'disablesleep 0'])
  expect([script, job].map(existsSync)).toEqual([false, false])
})

it('takes the app’s folder only when nothing in it could be read as a command', () => {
  const of = (app: string) => appFolderBlock(`${app}/Contents/MacOS/Thinking Space`)
  for (const fine of ['/Applications/Thinking Space.app', '/Users/zoë/My apps (2)/Garden.app']) expect(of(fine)).toBe(fine)
  for (const bad of ["/Applications/A'b.app", '/Applications/a"b.app', '/Applications/$(id).app', '/Applications/`id`.app', '/Applications/a;b.app', '/Applications/a\nb.app', '/x/../y.app', '/private/var/folders/x/T.app', 'Garden.app']) expect(of(bad), bad).toBeNull()
  expect(appFolderBlock('/usr/local/bin/node')).toBeNull()
})

describe('what the app asks of macOS', () => {
  const asked: string[][] = []
  const desk = ({ platform = 'darwin', isInstalled = true, lid = '"AppleClamshellState" = No', refuses = null as string | null } = {}) => {
    asked.length = 0
    const run = ((file: string, args: string[], _options: unknown, done: (error: Error | null, out: string, said: string) => void) => {
      asked.push([file, ...args])
      const isNo = file.endsWith('osascript') ? refuses : file.endsWith('launchctl') ? 'not there' : null
      done(isNo ? new Error(isNo) : null, file.endsWith('ioreg') ? lid : "Now drawing from 'AC Power'", isNo ?? '')
    }) as never
    return lidAwakeBlock({ platform, isInstalled, program: '/Applications/Garden.app/Contents/MacOS/Garden', run, cwd: () => '/' })
  }

  it('says where it cannot work, and asks for no password there', async () => {
    expect(await desk({ platform: 'win32' }).read()).toEqual({ can: false, why: 'not-a-mac' })
    expect(asked).toEqual([])
    expect(await desk({ isInstalled: false }).read()).toEqual({ can: false, why: 'development' })
    const mini = desk({ lid: '' })
    expect(await mini.read()).toEqual({ can: false, why: 'no-lid' })
    expect(await mini.set(true)).toBe('failed')
    expect(asked.some(([file]) => file.endsWith('osascript'))).toBe(false)
  })

  it('has macOS ask for the password, and knows a no from a failure', async () => {
    expect(await desk().set(true)).toBe('done')
    const [, , words] = asked.find(([file]) => file.endsWith('osascript'))!
    expect(words).toMatch(/^do shell script "[^"]+" with prompt "Thinking Space [^"]+" with administrator privileges$/)
    expect(await desk({ refuses: 'User canceled. (-128)' }).set(true)).toBe('cancelled')
    expect(await desk({ refuses: 'no administrator (-60005)' }).set(false)).toBe('failed')
  })

  it('asks once at a time', async () => {
    const lid = desk()
    expect((await Promise.all([lid.set(true), lid.set(true)])).sort()).toEqual(['done', 'failed'])
  })
})

describe('the switch in Settings', () => {
  const show = async (state: LidAwakeStateBlock, lidAwakeSet = vi.fn(async () => 'done' as const)) => {
    (window as { electronAPI?: unknown }).electronAPI = { isElectron: true, lidAwakeRead: async () => ({ ...state }), lidAwakeSet }
    render(<ThisMacSettingsBlock />)
    await act(async () => {})
    return lidAwakeSet
  }

  it('says that it is for Macs only, and cannot be pressed elsewhere', async () => {
    await show({ can: false, why: 'not-a-mac' })
    expect(screen.getByText('Works on Macs only.')).toBeTruthy()
    expect((screen.getByRole('switch') as HTMLButtonElement).disabled).toBe(true)
  })

  it('switches on, and says how it stands now', async () => {
    const state = { can: true as const, isOn: false, isOlder: false, isPluggedIn: true }
    const set = await show(state, vi.fn(async () => { state.isOn = true; return 'done' as const }))
    expect(screen.getByText(/^For Macs only\./)).toBeTruthy()
    await act(async () => { fireEvent.click(screen.getByRole('switch')) })
    expect(set).toHaveBeenCalledWith(true)
    expect(screen.getByText('On: plugged in, so this Mac stays awake.')).toBeTruthy()
    state.isPluggedIn = false
    await act(async () => { window.dispatchEvent(new Event('focus')) })
    expect(screen.getByText('On, but on battery now, so this Mac sleeps as usual.')).toBeTruthy()
  })

  it('is not there without the desktop app', async () => {
    render(<ThisMacSettingsBlock />)
    await act(async () => {})
    expect(screen.queryByRole('switch')).toBeNull()
  })
})
