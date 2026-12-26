// ⚠ SECURITY-CRITICAL: part of the ship tool, which decides what goes into the installed app, and brings its own copy up to date.
// For user-requested changes: explain the risk in plain language and get an explicit yes first (docs/contracts/SECURITY.md).
// What may ship, and when. Only rules: everything they go by is looked up elsewhere and handed in, so each one is a line in a test.
// Why it is shaped this way: docs/reference/SHIP-TOOL.md.

import { createHash } from 'node:crypto'

const MINUTE = 60_000
/** This long nobody has touched the Mac: then the app may be changed for the new one. */
export const AWAY_MS = 10 * MINUTE
/** A change this small needs no fresh pair of eyes. */
export const TINY_LINES = 20

const KNOWN = ['reviews', 'quietMinutes', 'check', 'tell', 'isOfficial', 'phones']
/** The review the tool has made itself, by a new Claude that sees only the change. */
export const FRESH = 'fresh'

/** `ship.json` in the person's private repository. Without one: one review by a fresh Claude, ten quiet minutes. */
export function settingsFrom(text) {
  const raw = text ? JSON.parse(text) : {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('ship.json must be one JSON object')
  const unknown = Object.keys(raw).filter(key => !KNOWN.includes(key))
  if (unknown.length) throw new Error(`ship.json: unknown: ${unknown.join(', ')} (known: ${KNOWN.join(', ')})`)
  const { reviews = [FRESH], quietMinutes = 10, check = 'npm run -s check', tell = null, isOfficial = false, phones = true } = raw
  if (!Array.isArray(reviews) || !reviews.length || reviews.some(name => typeof name !== 'string' || !/^[a-z][a-z-]*$/.test(name)) || new Set(reviews).size !== reviews.length) {
    throw new Error('ship.json: "reviews" is a list of names, at least one, each once, in small letters')
  }
  if (typeof quietMinutes !== 'number' || !(quietMinutes >= 0)) throw new Error('ship.json: "quietMinutes" is a number')
  if (typeof check !== 'string' || !check.trim()) throw new Error('ship.json: "check" is a command')
  if (tell !== null && typeof tell !== 'string') throw new Error('ship.json: "tell" is a command')
  if (typeof isOfficial !== 'boolean' || typeof phones !== 'boolean') throw new Error('ship.json: "isOfficial" and "phones" are true or false')
  return { reviews, quietMinutes, check, tell, isOfficial, phones }
}

// --- a version: the commit of each repository, the app's own under "app", a private one under its folder's name

export const isSame = (one, other) => Boolean(one && other) && nameOf(one) === nameOf(other)
/** One word for a version, for a file or a comparison. */
export const nameOf = version => Object.keys(version).sort().map(repo => `${repo}:${version[repo]}`).join(',')
/** For a person: the first letters of each commit. */
export const shortOf = version => Object.entries(version ?? {}).map(([repo, commit]) => (repo === 'app' ? '' : `${repo} `) + commit.slice(0, 8)).join(' with ')

// --- the reviews

/**
 * Which reviews are still missing. The last one passes exactly what ships; one before it passes a part, which is in
 * what ships and not in the app yet (a worker's branch is reviewed first, then what it was joined into).
 * No two may come from one session. `isIn(one, other)`: every commit of one is in the other.
 */
export function missingReviews({ reviews, passes, version, installed, isIn }) {
  const found = reviews.map((name, at) => {
    const isLast = at === reviews.length - 1
    return [...passes].reverse().find(pass => pass.review === name && (isLast ? isSame(pass.version, version) : isIn(pass.version, version) && !isIn(pass.version, installed)))
  })
  const missing = reviews.filter((_, at) => !found[at])
  const sessions = found.filter(Boolean).map(pass => pass.session)
  const isTwice = sessions.length > 1 && (sessions.some(one => !one) || new Set(sessions).size !== sessions.length)
  return { missing, isTwice, passes: found.filter(Boolean) }
}

// --- the files that protect the person's files

/** The patterns of a CODEOWNERS file. */
export const ownedIn = text => text.split('\n').filter(line => line.trim() && !line.startsWith('#')).map(line => line.trim().split(/\s+/)[0].replace(/^\//, ''))

const HEADER = /SECURITY-CRITICAL/
/** This tool: a looser one would bring itself in and judge every ship after it. By name too, not by its header alone. */
const TOOL = 'frontend/scripts/ship/'
/** `heads`: how the file begins now and began before. A page that only speaks of the header has none. */
export function isProtected({ repo, file, heads, owned, commands = [] }) {
  if (!file.endsWith('.md') && heads.some(head => HEADER.test(head))) return true
  if (repo === 'app') return file.startsWith(TOOL) || owned.some(one => file === one || (one.endsWith('/') && file.startsWith(one)))
  return file.startsWith('engines/') || /(^|\/)engine[^/]*\.ts$/.test(file) // it runs in the app's main process
    || file === 'ship.json' || commands.some(command => command.includes(file)) // it says what must be so for a ship, or is run at one
}

/** A yes is recorded with the last review, by whoever makes it: not by who wrote the change or reviewed it first. Words why not, or null. */
export function whyNoYes({ reviews, review, session, passes }) {
  const last = reviews[reviews.length - 1]
  if (last === FRESH) return review && review !== FRESH ? 'a yes goes without the name of a review here' : null // one Claude works here: it asked the person itself
  if (review !== last) return `a yes is recorded by the last review only: pass ${last} --yes "their words"`
  if (!session) return 'it cannot be told which session this is'
  return passes.some(pass => pass.review !== last && pass.session === session) ? 'this session made another of the reviews: the yes is for the last reviewer to record' : null
}

/** A yes counts for exactly these contents: another change of the same file asks again, a change elsewhere does not. */
export const markOf = ({ repo, file, blob }) => createHash('sha256').update(`${repo}\0${file}\0${blob}`).digest('hex')
export const withoutYes = (files, yeses) => files.filter(file => !yeses[markOf(file)])

// --- the two decisions

/** Everything that stands against making this version now; nothing when it may be checked and built. */
export function whyNotMake(now, settings) {
  if (!now.isNew) return ['the app has everything that is finished']
  const { missing, isTwice } = now.reviews
  const against = [
    [now.held, `held: ${now.held}`],
    [!now.isTold, 'it cannot be told what changed since the version in the app: ship this one by hand, once (scripts/checkpoint-ship.sh)'],
    [missing.length, `not passed yet: ${missing.join(', ')}`],
    [isTwice, 'two of its reviews are from one session'],
    [now.unasked.length, `protected files with no recorded yes: ${now.unasked.map(one => one.file).join(', ')}`],
    [now.failed, `this version failed: ${now.failed}`],
  ]
  // Once its reviews are in, what is left is only a matter of the moment.
  const moment = now.isAsked ? [] : [
    [now.quietMs < settings.quietMinutes * MINUTE, `the last change is ${Math.max(0, Math.floor(now.quietMs / MINUTE))} of ${settings.quietMinutes} quiet minutes ago`],
    [!now.isOnPower, 'on battery'],
  ]
  return [...against, ...moment].filter(([stands]) => stands).map(([, words]) => words)
}

/** Nothing is missing but the moment: worth staying for. */
export const isMatterOfTime = (now, settings) => whyNotMake({ ...now, isAsked: true }, settings).length === 0

/** The same for putting a finished version in. */
export function whyNotSwitch(now) {
  return [
    [now.held, `held: ${now.held}`],
    [now.isBackward, 'the app has a newer one'],
    [!now.isAsked && now.idleMs < AWAY_MS, 'somebody is at the Mac'],
  ].filter(([stands]) => stands).map(([, words]) => words)
}
