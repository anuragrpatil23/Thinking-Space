// ⚠ SECURITY-CRITICAL: part of the ship tool, which decides what goes into the installed app, and brings its own copy up to date.
// For user-requested changes: explain the risk in plain language and get an explicit yes first (docs/contracts/SECURITY.md).
// Switches: puts the version that lies ready in the place of the app, when nobody is at the Mac or the person
// pressed Restart; then watches it for ten minutes, and brings the one before back when it does not hold.

import { join } from 'node:path'
import { installedVersion, setupOf, tell } from './facts.mjs'
import * as repos from './repos.mjs'
import { isSame, settingsFrom, shortOf, whyNotSwitch } from './rules.mjs'

const MINUTE = 60_000
/** An app that did not quit (a question stands open in it) is asked again after this long. */
const AGAIN = 5 * MINUTE
export const LOOK_AFTER = [2 * MINUTE, 8 * MINUTE]
/** What the app writes when it finds another build in its place: this very ship. */
const EXPECTED = 'replaced by another build'

/** True: look again in a while. False: nothing lies ready that may go in. */
export async function switchTo({ record, mac }) {
  const { checkout, mode } = setupOf(record)
  const about = (version) => {
    const { text, repo } = repos.settingsTextOf(checkout, version)
    return { record, mac, checkout, settings: settingsFrom(text), settingsRepo: repo }
  }
  const under = record.read('shipping')
  if (under) return resume({ record, mac, under, about: about(under.version) })

  const ready = record.read('ready')
  const isPressed = Boolean(record.asked('restart'))
  record.answered('restart')
  if (!ready || mode === 'off') return false
  const installed = installedVersion(record, checkout, mac)
  if (isSame(installed.version, ready.version)) { record.remove('ready'); return false } // somebody put it in by hand
  const against = whyNotSwitch({
    held: record.read('held')?.why, isAsked: isPressed || Boolean(record.asked('now')), idleMs: mac.idleMs(),
    isBackward: repos.isIn(checkout, ready.version, installed.version),
  })
  if (record.read('held')) record.answered('now')
  if (against.length) return !record.read('held')
  if (!isPressed && Date.now() - (ready.triedAt ?? 0) < AGAIN) return true

  const shipping = { version: ready.version, before: installed.app, stamp: installed.stamp, phones: ready.phones, at: Date.now(), stage: 'swap', trouble: mac.troubleOf(installed.app) }
  record.write('shipping', shipping)
  record.log(`switching to ${shortOf(ready.version)}`)
  if (!await mac.quit(installed.app)) {
    record.remove('shipping'); record.answered('now')
    record.write('ready', { ...ready, triedAt: Date.now() })
    record.log('the app did not quit when asked, so it stays; tried again later')
    return true
  }
  // The script it was built with: a copy of the app is made first, then the new one is put beside and renamed.
  const exit = await mac.runInto(join(record.place, 'switch.out'), '/bin/bash', [join(record.place, 'ready/install.sh')], { cwd: record.place, env: { SHIP_BEHIND: isPressed ? '' : '1' } })
  const after = installedVersion(record, checkout, mac)
  if (exit || !isSame(after.version, ready.version)) {
    if (after.app) mac.open(after.app)
    return giveUp({ record, about: about(ready.version), shipping, why: `the new app could not be put in (${join(record.place, 'switch.out')})` })
  }
  await mac.sleep(20_000)
  record.write('shipping', { ...shipping, app: after.app, stage: 'watch' })
  record.write('last', { version: ready.version, app: after.app, at: Date.now() })
  record.remove('ready'); record.answered('now')
  await tell(about(ready.version), 'in', `the app is ${shortOf(ready.version)} now`, ready.version)
  return watch({ record, mac, shipping: { ...shipping, app: after.app }, about: about(ready.version) })
}

async function watch({ record, mac, shipping, about }) {
  const { app, version, trouble } = shipping
  const takeBack = why => bringBack({ record, mac, shipping, about, why })
  if (!mac.runsOf(app).length) return takeBack('the new app did not start')
  let later = trouble
  let memory = {}
  for (const wait of mac.lookAfter ?? LOOK_AFTER) {
    await mac.sleep(wait)
    later = mac.troubleOf(app)
    const crashed = later.crashes.filter(name => !trouble.crashes.includes(name))
    if (crashed.length) return takeBack(`the new app crashed (${crashed.join(', ')})`)
    const runs = mac.runsOf(app).length
    const start = mac.startOf(app, shipping.at)
    if (!runs && start !== 'none') return takeBack('the new app is gone, with no word why')
    if (runs && start !== 'this') return takeBack('the new app runs, but did not write down its start')
    memory = mac.memoryOf(app)
  }
  record.write('last', { ...record.read('last'), phones: shipping.phones ? 'waiting' : 'nothing new for them' })
  record.remove('shipping')
  const known = new Set(trouble.lines)
  const news = later.lines.filter(line => !known.has(line) && !line.includes(EXPECTED)).length
  const notes = [...mac.tooMuchIn(memory), ...(news ? [`${news} new lines in the error log`] : [])]
  await tell(about, 'shipped', `${shortOf(version)} holds${notes.length ? `, but look: ${notes.join('; ')}` : ''}`, version)
  return true // the iPhone and iPad come now, and whatever is finished meanwhile
}

/** The Mac was restarted, or the job was ended, half-way. */
async function resume({ record, mac, under, about }) {
  const app = under.app ?? under.before
  if (under.stage === 'watch') {
    if (!mac.runsOf(app).length) { mac.open(app, { behind: true }); await mac.sleep(20_000) }
    return watch({ record, mac, shipping: { ...under, at: 0 }, about })
  }
  if (!mac.runsOf(app).length) mac.open(app)
  return giveUp({ record, about, shipping: under, why: 'it broke off half-way, with no word why' })
}

async function giveUp({ record, about, shipping, why }) {
  record.write('held', { why, at: Date.now() })
  record.remove('shipping'); record.answered('now')
  await tell(about, 'failed', `${shortOf(shipping.version)}: ${why}. Nothing ships until \`ship go\``, shipping.version)
  return false
}

async function bringBack({ record, mac, shipping, about, why }) {
  const { app, before, stamp, version } = shipping
  record.write('held', { why, at: Date.now() })
  if (!await mac.quit(app)) mac.endByForce(app)
  const isBack = mac.putBack({ app, before, stamp })
  mac.open(isBack ? before : app)
  if (isBack) record.write('last', { app: before, at: Date.now() })
  record.remove('shipping')
  await tell(about, isBack ? 'taken-back' : 'failed', `${shortOf(version)}: ${why}. The one before ${isBack ? 'is back' : 'could NOT be brought back'}. Nothing ships until \`ship go\``, version)
  return false
}
