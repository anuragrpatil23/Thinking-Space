// ⚠ SECURITY-CRITICAL: part of the ship tool, which decides what goes into the installed app, and brings its own copy up to date.
// For user-requested changes: explain the risk in plain language and get an explicit yes first (docs/contracts/SECURITY.md).
// Makes: checks a finished version, builds the app from it, and lays it ready. The app that runs is not touched.
// Nothing else uses the tool's own copy of the code, so the iPhone and iPad are built here too.

import { existsSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { lookUp, setupOf, tell } from './facts.mjs'
import * as repos from './repos.mjs'
import { isMatterOfTime, isSame, settingsFrom, shortOf, whyNotMake } from './rules.mjs'

const PHONE = /^frontend\/(src\/|ios\/|public\/|package\.json$)/
/** Whether an iPhone would see anything of this change. */
export const isForPhone = changed => changed.some(({ repo, file }) => repo !== 'app' || PHONE.test(file))

const lastWords = (file) => { try { return readFileSync(file, 'utf8').split('\n').map(line => line.trim()).filter(line => /✗|FAIL|rror/.test(line)).slice(0, 3).join(' | ') || 'no words' } catch { return 'no words' } }

/** True: look again in a while, there is more to do or to wait for. False: nothing, until something is passed. */
export async function make({ record, mac }) {
  if (record.read('shipping')) return true // one is being put in, and watched
  if (setupOf(record).mode === 'off') return false
  if (await phones({ record, mac })) return true
  const now = lookUp(record, mac)
  const against = whyNotMake(now, now.settings)
  if (against.length) {
    await askForYes({ record, mac, now })
    if (now.isAsked && !now.ready) { record.answered('now'); record.log(`not shipped: ${against.join('; ')}`) }
    return isMatterOfTime(now, now.settings)
  }
  if (now.mode === 'trial') {
    record.answered('now')
    if (record.read('would')?.version && isSame(record.read('would').version, now.version)) return false
    record.write('would', { version: now.version, at: Date.now() })
    record.log(`trial: would ship ${shortOf(now.version)}: ${repos.titlesSince(now.checkout, now.installed.version, now.version).slice(0, 5).join(' | ')}`)
    return false
  }

  const fail = async (what, file) => {
    const why = `${what} (${lastWords(file)})`
    record.write('failed', { version: now.version, why, at: Date.now() })
    record.answered('now')
    await tell({ record, mac, ...now }, 'failed', `${shortOf(now.version)} was not shipped: ${why}. The whole of it: ${file}`, now.version)
    return false
  }
  const code = repos.standOn(now.checkout, join(record.place, 'build'), now.version)
  const frontend = join(code, 'frontend')
  record.log(`checking ${shortOf(now.version)}`)
  const checked = join(record.place, 'check.out')
  if (await mac.runInto(checked, '/bin/sh', ['-c', now.settings.check], { cwd: frontend })) return fail('the check did not pass', checked)
  while (record.read('shipping')) await mac.sleep(5000) // what lies ready is being put in; it is not taken from under it
  // Newer work came in meanwhile: that is what ships, once it has been quiet again.
  if (!isSame(repos.finishedIn(now.checkout), now.version)) {
    record.log('newer work came in during the check: that is shipped instead')
    return true
  }

  const ready = join(record.place, 'ready')
  record.remove('ready') // first the word, then the thing: a half-made one is never taken for ready
  rmSync(ready, { recursive: true, force: true })
  const built = join(record.place, 'build.out')
  if (await mac.runInto(built, join(code, 'scripts/checkpoint-ship.sh'), ['--build-only', ready], { cwd: code })) return fail('the build did not go through', built)
  record.write('ready', { version: now.version, at: Date.now(), phones: now.settings.phones && isForPhone(now.changed) })
  record.log(`ready: ${shortOf(now.version)}`)
  return true
}

/** All reviews are in and only a yes is missing: whoever passed it was told then, so this is said once and no more. */
async function askForYes({ record, mac, now }) {
  const { missing, isTwice } = now.reviews
  if (!now.isNew || now.mode === 'trial' || missing.length || isTwice || !now.unasked.length || isSame(record.read('asked-yes')?.version, now.version)) return
  record.write('asked-yes', { version: now.version, at: Date.now() })
  await tell({ record, mac, ...now }, 'ask', `${shortOf(now.version)} waits for one yes, to ${now.unasked.map(one => one.file).join(', ')}. The last reviewer records it, once the person gave it: npm run ship -- pass … --yes "their words"`, now.version)
}

/** The iPhone and iPad get what has proven itself on the Mac. True when that took this turn. */
async function phones({ record, mac }) {
  const last = record.read('last')
  if (last?.phones !== 'waiting') return false
  const { checkout } = setupOf(record)
  if (!existsSync(join(record.place, '../ios-device.json'))) { record.write('last', { ...last, phones: 'none here' }); return false }
  const code = repos.standOn(checkout, join(record.place, 'build'), last.version)
  const file = join(record.place, 'phones.out')
  // Its own look at the checkout is for one made by hand: these are the commits that were checked.
  const exit = await mac.runInto(file, join(code, 'scripts/checkpoint-ship-ios.sh'), ['--dirty'], { cwd: code })
  record.write('last', { ...last, phones: exit === 0 ? 'done' : 'not reached' })
  const { text, repo } = repos.settingsTextOf(checkout, last.version)
  await tell({ record, mac, checkout, settings: settingsFrom(text), settingsRepo: repo }, exit === 0 ? 'phones' : 'phones-missed', exit === 0 ? `${shortOf(last.version)} is on the iPhone and iPad too` : `an iPhone or iPad did not get ${shortOf(last.version)}: ${file}`, last.version)
  return true
}

