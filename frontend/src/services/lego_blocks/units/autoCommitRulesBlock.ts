// The rules of "Auto-commit and push", none of which touch a file: what git says changed, which
// new files hold a snapshot back, when one is due, and the words for how it went.
import { formatTabCountBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'

export interface GitChangeBlock {
  /** From the top of the folder. */
  path: string
  /** Not in git before. A folder that is new stands here once, with `isFolder`. */
  isNew: boolean
  /** New, and git was already told of it. */
  isAdded: boolean
  isFolder: boolean
  isGone: boolean
  /** Two versions that nobody has joined yet. */
  isClash: boolean
}

const ESCAPES: Record<string, string> = { a: '\x07', b: '\b', t: '\t', n: '\n', v: '\v', f: '\f', r: '\r' }

/** Git puts a name with a space or a quote in it between quotes; other alphabets come as they are (`core.quotepath=off`). */
function unquoteBlock(name: string): string {
  if (!name.startsWith('"') || !name.endsWith('"') || name.length < 2) return name
  return name.slice(1, -1).replace(/\\([0-7]{3}|.)/g, (_all, code: string) => (code.length === 3 ? String.fromCharCode(parseInt(code, 8)) : ESCAPES[code] ?? code))
}

/** `git status --porcelain`, one change a line. */
export function parseGitChangesBlock(status: string): GitChangeBlock[] {
  return status.split('\n').filter(line => line.length > 3).map((line) => {
    const [index, tree] = line
    // A file that was moved: "old -> new"; only the new name is there to look at
    const moved = /[RC]/.test(index + tree) ? /^(?:"(?:[^"\\]|\\.)*"|.*?) -> (.*)$/.exec(line.slice(3)) : null
    const path = unquoteBlock(moved ? moved[1] : line.slice(3))
    return {
      path: path.replace(/\/$/, ''),
      isFolder: path.endsWith('/'),
      isNew: index === '?' || index === 'A',
      isAdded: index === 'A',
      isGone: tree === 'D' || (index === 'D' && tree === ' '),
      isClash: index === 'U' || tree === 'U' || (index === 'A' && tree === 'A') || (index === 'D' && tree === 'D'),
    }
  })
}

export const AUTO_COMMIT_MAX_BYTES = 50 * 1024 * 1024

/** Names that usually hold a password or a key. */
const SECRET_NAMES = [
  /^\.env(\..+)?$/, /\.env$/, /\.(pem|p8|p12|pfx|jks|keystore|kdbx|ovpn)$/, /^id_(rsa|dsa|ecdsa|ed25519)$/,
  /^\.(netrc|npmrc|pypirc|pgpass|git-credentials|htpasswd)$/, /^credentials(\.json)?$/,
  /^client_secret.*\.json$/, /^service[-_]?account.*\.json$/, /^secrets?\.(json|ya?ml|toml|txt)$/,
]
/** Made to be shared, with nothing filled in. */
const SAMPLE_NAME = /\.(example|sample|template|dist)$/

/** The names above that start with a dot, which a listing of a folder leaves out: each is asked for by name. */
export const HIDDEN_SECRET_NAMES_BLOCK = [
  '.env', '.env.local', '.env.development', '.env.production', '.env.staging', '.env.test',
  '.netrc', '.npmrc', '.pypirc', '.pgpass', '.git-credentials', '.htpasswd',
]

export interface HeldFileBlock {
  path: string
  why: 'large' | 'secret'
  bytes: number
  /** Git was already told of it: a line in .gitignore no longer keeps it out. */
  isAdded?: boolean
}

/** Why a new file is not sent without being asked about, or null. */
export function whyHeldBlock(path: string, bytes: number): HeldFileBlock['why'] | null {
  const name = (path.split('/').pop() ?? '').toLowerCase()
  if (bytes > AUTO_COMMIT_MAX_BYTES) return 'large'
  // A Keynote presentation ends in .key too, and is never this small
  const isKey = name.endsWith('.key') && bytes < 20_000
  return isKey || (!SAMPLE_NAME.test(name) && SECRET_NAMES.some(one => one.test(name))) ? 'secret' : null
}

/** The line in the .gitignore at the top that keeps out this one file and nothing else. */
export function gitignoreLineBlock(path: string): string {
  if (/[\r\n]/.test(path)) throw new Error('A name with a line break in it cannot be written in .gitignore.')
  return `/${path.replace(/[\\*?[\]]/g, '\\$&').replace(/ +$/, spaces => '\\ '.repeat(spaces.length))}`
}

const linesOf = (gitignore: string): string[] => gitignore.split(/\r?\n/)

export function addGitignoreLineBlock(gitignore: string | null, path: string): string | null {
  const line = gitignoreLineBlock(path)
  const now = gitignore ?? ''
  if (linesOf(now).includes(line)) return gitignore
  const end = now.includes('\r\n') ? '\r\n' : '\n'
  return `${now}${now && !now.endsWith('\n') ? end : ''}${line}${end}`
}

/**
 * Whether this .gitignore certainly keeps the file out. Only what is plain is believed (the file's own line,
 * and a bare name or `*.ending`, with no exception near it): a wrong "no" asks once more, a wrong "yes" sends a key.
 */
export function isKeptOutBlock(gitignore: string, path: string): boolean {
  const lines = linesOf(gitignore)
  const exceptions = lines.filter(line => line.startsWith('!')).map(line => line.slice(1))
  if (exceptions.some(line => !line.startsWith('/') || path.startsWith(line.slice(1).replace(/\/$/, '')) || /[*?[\\]/.test(line))) return false
  if (lines.includes(gitignoreLineBlock(path))) return true
  const parts = path.split('/')
  return lines.some((line) => {
    if (!/^[\w.*-]+\/?$/.test(line)) return false
    const name = new RegExp(`^${line.replace(/\/$/, '').replace(/[.]/g, '\\.').replace(/\*+/g, '.*')}$`)
    return parts.some((part, at) => (at < parts.length - 1 || !line.endsWith('/')) && name.test(part))
  })
}

/** Midday and an hour before midnight, by this computer's clock. */
const HOURS = [12, 23]

/** The last time a snapshot should have been made, and the next. */
export function autoCommitTimesBlock(now: number): { last: number; next: number } {
  const day = new Date(now)
  const times = [-1, 0, 1].flatMap(days => HOURS.map(hour => new Date(day.getFullYear(), day.getMonth(), day.getDate() + days, hour).getTime()))
  return { last: Math.max(...times.filter(at => at <= now)), next: Math.min(...times.filter(at => at > now)) }
}

/** "12:00 PM and 11:00 PM", as this person writes the time. */
export const autoCommitHoursBlock = (): string => HOURS
  .map(hour => new Date(2026, 0, 1, hour).toLocaleTimeString(appLocaleBlock(), { hour: 'numeric', minute: '2-digit' })).join(' and ')

export const plainSnapshotMessageBlock = (now: number): string => `Snapshot, ${new Date(now).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`

/** The one problem that passes by itself. Git says "unable to access" of a refused sign-in too, so that alone does not count. */
export const isNoConnectionBlock = (said: string): boolean =>
  !/error: 40[13]|permission denied/i.test(said) && /could not resolve|(failed|couldn't|could not) (to )?connect|timed out|network is|no route to host|connection (refused|reset|closed)/i.test(said)

const MINUTE = 60_000

/**
 * How long the folder must have been quiet, after waiting this long: sessions can write in it for hours on end,
 * and it still has to be sent the same day. `atLeast` is the time between two looks. Null when it no longer counts.
 */
export function quietNeededBlock(waitedMs: number): { quiet: number; atLeast: number; until: number } | null {
  if (waitedMs < 60 * MINUTE) return { quiet: 5 * MINUTE, atLeast: MINUTE, until: 60 * MINUTE - waitedMs }
  if (waitedMs < 180 * MINUTE) return { quiet: MINUTE, atLeast: 2 * MINUTE, until: 180 * MINUTE - waitedMs }
  return null
}

/** What git said of a push that did not go through, in a few words. */
export function pushProblemBlock(said: string): string {
  if (/non-fast-forward|fetch first|\[rejected\]/i.test(said)) return 'Not pushed: the other side has newer commits. Pull them first.'
  if (/no upstream|no configured push|does not appear to be a git repository/i.test(said)) return 'Not pushed: this branch is not linked to a remote'
  if (/permission denied|authentication|could not read username|error: 40[13]/i.test(said)) return 'Not pushed: the sign-in was not accepted'
  if (isNoConnectionBlock(said)) return 'Not pushed: no connection. It tries again by itself.'
  return `Not pushed: ${(said.split('\n').find(line => /^(error|fatal|remote):/.test(line)) ?? said.split('\n')[0]).replace(/^(error|fatal|remote):\s*/, '').slice(0, 90)}`
}

/** "photo.mov is 120 MB: nothing was pushed", for the menu. */
export function heldLineBlock(held: HeldFileBlock[]): string {
  const [first] = held
  const name = first.path.split('/').pop()
  const more = held.length > 1 ? `, and ${formatTabCountBlock(held.length - 1, 'more file')}` : ''
  return `Nothing pushed: ${name} ${first.why === 'large' ? `is ${Math.round(first.bytes / 1024 / 1024).toLocaleString()} MB` : 'may hold a password or key'}${more}`
}
