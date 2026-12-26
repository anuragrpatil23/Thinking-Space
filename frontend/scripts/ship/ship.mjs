#!/usr/bin/env node
// ⚠ SECURITY-CRITICAL: part of the ship tool, which decides what goes into the installed app, and brings its own copy up to date.
// For user-requested changes: explain the risk in plain language and get an explicit yes first (docs/contracts/SECURITY.md).
// Ships what is finished, by itself: once every review has passed it and nothing new came for ten minutes, it is checked,
// built, and put in when nobody is at the Mac. Nobody has to say so. How it is used: docs/workflows/ship-a-checkpoint.md.

import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { installedVersion, lookUp, setupOf } from './facts.mjs'
import * as mac from './mac.mjs'
import { recordAt } from './record.mjs'
import * as repos from './repos.mjs'
import { freshReview } from './review.mjs'
import { FRESH, TINY_LINES, isMatterOfTime, isSame, markOf, settingsFrom, shortOf, whyNoYes, whyNotMake, whyNotSwitch, withoutYes } from './rules.mjs'
import { run } from './run.mjs'
import { isRunning, startHelper } from './start.mjs'

const USE = `npm run ship -- <command>

  status                 what is in the app, what waits, and for what
  pass                   a new Claude reviews the change where you stand, and passes it or says what is wrong
    --tiny "why"         without one, for a change of at most ${TINY_LINES} lines that protects nothing
    --yes "their words"  the person said yes to a change of protected files
  pass <review>          the review of that name in ship.json is done, by you
  hold "why" | go        ship nothing until go
  now                    do not wait for the quiet minutes, nor for the person to be away
  setup [--trial] | off  from now on a pass ships (--trial: only say what it would ship), or no longer`

export function wordsOf(args, flags) {
  const named = {}
  const words = []
  for (let at = 0; at < args.length; at += 1) {
    if (!args[at].startsWith('--')) { words.push(args[at]); continue }
    const flag = args[at].slice(2)
    if (!(flag in flags)) throw new Error(`--${flag} is no flag of this`)
    if (!flags[flag]) { named[flag] = true; continue }
    if (args[at + 1] === undefined || args[at + 1].startsWith('--')) throw new Error(`--${flag} needs a word after it`)
    named[flag] = args[at += 1]
  }
  return { words, named }
}

/** The helper for this Mac; nothing where shipping by itself is off. */
async function help(record) {
  const { checkout, mode } = setupOf(record)
  if (mode === 'off') return console.log('Shipping by itself is off here: npm run ship -- setup')
  const { app, version } = installedVersion(record, checkout, mac)
  if (!version) throw new Error('it cannot be told what is in the app: ship once by hand (scripts/checkpoint-ship.sh)')
  return startHelper({ record, checkout, app, commit: version.app })
}

async function status(record) {
  const now = lookUp(record, mac)
  const { version, installed, ready, held, isAsked } = now
  console.log(`In the app: ${installed.version ? shortOf(installed.version) : 'not known'}. Finished: ${shortOf(version)}.${now.mode === 'trial' ? ' On trial: it only says what it would ship.' : ''}`)
  const under = record.read('shipping')
  if (under) console.log(`Being put in, and watched for ten minutes: ${shortOf(under.version)}.`)
  else if (ready) console.log([`Ready: ${shortOf(ready.version)}`, ...whyNotSwitch({ held, isAsked, idleMs: mac.idleMs(), isBackward: false })].join('; waits: '))
  if (now.isNew && installed.version) {
    const titles = repos.titlesSince(now.checkout, installed.version, version)
    console.log([`Not in the app yet (${titles.length}):`, ...titles.slice(0, 12), ...(titles.length > 12 ? ['…'] : [])].join('\n  '))
  }
  if (!under && !(ready && !now.isNew)) console.log(whyNotMake(now, now.settings).map(one => `- ${one}`).join('\n') || 'It is checked and built next.')
  // The Mac was restarted meanwhile, say: whoever looks sets it going again.
  const isLeft = under || (ready && !held) || record.read('last')?.phones === 'waiting' || (isMatterOfTime(now, now.settings) && !isSame(record.read('would')?.version, version))
  if (now.mode !== 'off' && isLeft && !isRunning(record)) await help(record)
}

const yesBy = reviews => (reviews[reviews.length - 1] === FRESH ? '' : `${reviews[reviews.length - 1]} `)

async function pass(record, args) {
  const { words: [review, ...more], named } = wordsOf(args, { as: 1, note: 1, tiny: 1, yes: 1 })
  if (more.length) throw new Error(`one review at a time, not also ${more.join(', ')}`)
  const { checkout } = setupOf(record)
  const { here, main } = repos.checkoutOf(process.cwd())
  if (resolve(main) !== resolve(checkout)) throw new Error(`this is not a copy of ${checkout}`)
  const unsaved = repos.unsavedIn(here)
  if (unsaved.length) throw new Error(`not passed: something is not committed (${unsaved.join(', ')})`)
  const version = repos.headsOf(here)
  const settings = settingsFrom(repos.settingsTextOf(here, version).text)
  const installed = installedVersion(record, checkout, mac).version
  if (!installed) throw new Error('it cannot be told what is in the app: ship once by hand (scripts/checkpoint-ship.sh)')
  const changed = repos.changedSince(here, installed, version)
  const guarded = withoutYes(repos.protectedOf(here, changed, { from: installed, to: version, isOfficial: settings.isOfficial }), record.yeses())

  let session = process.env.CLAUDE_CODE_SESSION_ID || named.as || null
  if (named.yes) {
    const passes = record.passes().filter(one => repos.isIn(here, one.version, version) && !repos.isIn(here, one.version, installed))
    const why = whyNoYes({ reviews: settings.reviews, review, session, passes })
    if (why) throw new Error(`no yes recorded: ${why}`)
    for (const one of guarded) record.addYes({ mark: markOf(one), ...one, words: named.yes, by: named.as ?? session, session, at: Date.now() })
    record.log(guarded.length ? `yes to ${guarded.map(one => one.file).join(', ')}: ${named.yes}` : 'nothing here needs a yes')
    if (!review && !named.tiny) return help(record)
  }
  const name = review ?? FRESH
  if (!settings.reviews.includes(name)) throw new Error(`ship.json names no review "${name}": ${settings.reviews.join(', ')}`)
  let note = named.note ?? null
  if (name === FRESH) {
    session = `fresh-${randomUUID()}`
    if (named.tiny) {
      const lines = repos.linesChanged(here, installed, version)
      if (lines > TINY_LINES || guarded.length) throw new Error(`not tiny: ${guarded.length ? 'it changes protected files' : `${lines} lines`}. Have it reviewed: npm run ship -- pass`)
      note = `tiny: ${named.tiny}`
    } else {
      const { said, isPassed } = freshReview(Object.entries(repos.reposOf(here)).map(([repo, where]) => ({ where, from: installed[repo], to: version[repo] })).filter(({ from, to }) => from !== to), here)
      console.log(said)
      if (!isPassed) throw new Error(isPassed === null ? 'not passed: the review did not come to an end' : 'not passed: mend it, commit, and pass it again')
    }
  }
  record.addPass({ review: name, version, session, by: named.as ?? null, note, at: Date.now() })
  record.log(`passed (${name}): ${shortOf(version)}`)
  const left = withoutYes(guarded, record.yeses())
  if (left.length) {
    console.log(`It waits for one yes from the person, for it changes what protects their files: ${left.map(one => one.file).join(', ')}.
Had they said yes to this already? Then do not ask again: npm run ship -- pass ${yesBy(settings.reviews)}--yes "their words"${yesBy(settings.reviews) && ' (the last reviewer does)'}
Else tell them in plain words what it changes, and if the thing they asked for does not need it, offer to undo it: "This changes a part that protects your files. Your tab doesn't need it. Shall I undo it?"`)
  }
  return help(record)
}

export async function main([command = 'status', ...args], record = recordAt()) {
  if (command === 'status') return status(record)
  if (command === 'pass') return pass(record, args)
  if (command === 'hold') { record.write('held', { why: args.join(' ') || 'no reason given', at: Date.now() }); return record.log(`held: ${args.join(' ')}`) }
  if (command === 'go') { record.remove('held'); record.remove('failed'); record.log('go'); return help(record) }
  if (command === 'now') { setupOf(record); record.ask('now'); await help(record); return console.log('Asked. What stands against it, if anything: npm run ship -- status') }
  if (command === 'setup' && args[0] === 'off') { record.write('setup', { ...setupOf(record), mode: 'off' }); // a helper that runs sees it, and brings what it is putting in to its end
     return console.log('Nothing ships by itself any more. What was recorded stays.') }
  if (command === 'setup') {
    const { named } = wordsOf(args, { trial: 0 })
    if (process.platform !== 'darwin') throw new Error('shipping by itself is for a Mac only, for now')
    const { main: checkout } = repos.checkoutOf(process.cwd())
    const { app } = installedVersion(record, checkout, mac)
    if (!app) throw new Error('the app is not installed yet: scripts/checkpoint-ship.sh once, by hand')
    record.write('setup', { checkout, mode: named.trial ? 'trial' : 'on' })
    record.remove('would')
    return status(record)
  }
  if (command === 'run') return run({ record, mac })
  console.log(USE)
  if (!['help', '--help'].includes(command)) process.exitCode = 2
  return undefined
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  delete process.env.ELECTRON_RUN_AS_NODE // the helper runs as Node inside the app's program; what it starts must not
  main(process.argv.slice(2)).catch((error) => { console.error(error.message); process.exitCode = 1 })
}
