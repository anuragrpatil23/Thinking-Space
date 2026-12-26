// ⚠ SECURITY-CRITICAL: part of the ship tool, which decides what goes into the installed app, and brings its own copy up to date.
// For user-requested changes: explain the risk in plain language and get an explicit yes first (docs/contracts/SECURITY.md).
// Everything the rules go by, looked up once.

import { basename, join } from 'node:path'
import { createRequire } from 'node:module'
import * as repos from './repos.mjs'
import { isSame, missingReviews, settingsFrom, withoutYes } from './rules.mjs'

/** This copy's own name, from the checkout (docs/reference/APP-IDENTITY.md). */
export const appNameOf = checkout => createRequire(import.meta.url)(join(checkout, 'frontend/scripts/app-identity.cjs')).readAppIdentity({ frontend: join(checkout, 'frontend') }).name

export function setupOf(record) {
  const setup = record.read('setup')
  if (!setup) throw new Error('not set up on this Mac yet: npm run ship -- setup')
  return setup
}

/** Which version the app is, whole; null when it cannot be told. */
export function installedVersion(record, checkout, mac) {
  const app = mac.installedApp(appNameOf(checkout), record.read('last')?.app)
  return { app, stamp: app ? mac.stampOf(app) : '', version: app ? repos.wholeOf(checkout, mac.versionInStamp(mac.stampOf(app))) : null }
}

export function lookUp(record, mac, now = Date.now()) {
  const { checkout, mode } = setupOf(record)
  const version = repos.finishedIn(checkout)
  const installed = installedVersion(record, checkout, mac)
  const { text, repo } = repos.settingsTextOf(checkout, version)
  const settings = settingsFrom(text)
  const ready = record.read('ready')
  const isNew = !isSame(version, installed.version) && !isSame(version, ready?.version)
  const passes = record.passes()
  const reviews = missingReviews({ reviews: settings.reviews, passes, version, installed: installed.version, isIn: (one, other) => repos.isIn(checkout, one, other) })
  const changed = isNew && installed.version ? repos.changedSince(checkout, installed.version, version) : []
  const guarded = changed.length ? repos.protectedOf(checkout, changed, { from: installed.version, to: version, isOfficial: settings.isOfficial }) : []
  const failed = record.read('failed')
  return {
    checkout, mode, version, installed, settings, settingsRepo: repo, ready, isNew, reviews, changed,
    isTold: Boolean(installed.version),
    unasked: withoutYes(guarded, record.yeses()),
    held: record.read('held')?.why ?? null,
    failed: failed && isSame(failed.version, version) ? failed.why : null,
    isAsked: Boolean(record.asked('now')),
    quietMs: now - Math.max(repos.lastCommitAt(checkout, version), ...reviews.passes.map(pass => pass.at)),
    isOnPower: mac.isOnPower(),
  }
}

/** Tells whoever should hear of it: the person's own command when `ship.json` names one, a notification when not and it cannot wait. */
export async function tell({ record, mac, checkout, settings, settingsRepo }, event, words, version) {
  record.log(`${event}: ${words}`)
  if (settings?.tell) {
    const code = await mac.runInto(join(record.place, 'tell.out'), '/bin/sh', ['-c', `${settings.tell} "$@"`, 'ship', event, words, JSON.stringify(version ?? null)], { cwd: repos.reposOf(checkout)[settingsRepo] })
    if (code === 0) return
    record.log(`"tell" in ship.json did not go through (${basename(record.place)}/tell.out)`)
  }
  if (['failed', 'taken-back', 'ask'].includes(event)) mac.notify(words)
}
