// ⚠ SECURITY-CRITICAL: part of the ship tool, which decides what goes into the installed app, and brings its own copy up to date.
// For user-requested changes: explain the risk in plain language and get an explicit yes first (docs/contracts/SECURITY.md).
// What git knows: the app's repository and the private ones inside it, what is finished, and what changed since the version in the app.

import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, realpathSync, symlinkSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { isProtected, ownedIn } from './rules.mjs'

const TABS = 'frontend/src/personal_extension'
const OFFICIAL = /[:/]anuragrpatil23\/thinking-space(\.git)?$/i
const PACKAGES = ['frontend/node_modules', 'frontend/electron/node_modules']

export const git = (where, ...words) => execFileSync('git', ['-C', where, ...words], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28 }).trimEnd()
const tryGit = (where, ...words) => { try { return git(where, ...words) } catch { return null } }

/** Where each repository of a checkout is: `app`, and a private one by its folder's name. */
export function reposOf(checkout) {
  const inside = existsSync(join(checkout, TABS)) ? readdirSync(join(checkout, TABS)).filter(name => existsSync(join(checkout, TABS, name, '.git'))).sort() : []
  return { app: checkout, ...Object.fromEntries(inside.map(name => [name, join(checkout, TABS, name)])) }
}

/** The checkout a folder is in, also from inside a private repository, and the main one of all its worktrees. */
export function checkoutOf(folder) {
  let top = git(folder, 'rev-parse', '--show-toplevel')
  if (dirname(top).endsWith(TABS)) top = git(dirname(top), 'rev-parse', '--show-toplevel')
  return { here: top, main: git(top, 'worktree', 'list', '--porcelain').split('\n')[0].replace(/^worktree /, '') }
}

export const headsOf = checkout => Object.fromEntries(Object.entries(reposOf(checkout)).map(([repo, where]) => [repo, git(where, 'rev-parse', 'HEAD')]))
/** What is not committed, by repository. */
export const unsavedIn = checkout => Object.entries(reposOf(checkout)).filter(([, where]) => git(where, 'status', '--porcelain')).map(([repo]) => repo)

/** What is finished: `main` of each repository, whatever is checked out; where there is no `main`, what is checked out. */
export function finishedIn(checkout) {
  return Object.fromEntries(Object.entries(reposOf(checkout)).map(([repo, where]) => [repo, tryGit(where, 'rev-parse', '--verify', '-q', 'refs/heads/main') || git(where, 'rev-parse', 'HEAD')]))
}

/** Whole names of the commits a stamp names in short; null when one is not known here. */
export function wholeOf(checkout, stamp) {
  const repos = reposOf(checkout)
  const whole = Object.fromEntries(Object.entries(stamp ?? {}).map(([repo, commit]) => [repo, repos[repo] && tryGit(repos[repo], 'rev-parse', '--verify', '-q', `${commit}^{commit}`)]))
  return stamp && Object.values(whole).every(Boolean) ? whole : null
}

/** Every commit of one version is in the other. */
export function isIn(checkout, one, other) {
  const repos = reposOf(checkout)
  return Boolean(one && other) && Object.keys(one).every(repo => repos[repo] && other[repo] && tryGit(repos[repo], 'merge-base', '--is-ancestor', one[repo], other[repo]) !== null)
}

const show = (where, commit, file) => (commit && tryGit(where, 'show', `${commit}:${file}`)) || ''

/** What changed since `from`, as { repo, file, blob }. A repository that is new since then: all that is in it. */
export function changedSince(checkout, from, to) {
  return Object.entries(reposOf(checkout)).flatMap(([repo, where]) => {
    const files = from[repo]
      ? git(where, 'diff', '--name-only', '--no-renames', '-z', from[repo], to[repo])
      : git(where, 'ls-tree', '-r', '--name-only', '-z', to[repo])
    return files.split('\0').filter(Boolean).map(file => ({ repo, file, blob: tryGit(where, 'rev-parse', '--verify', '-q', `${to[repo]}:${file}`) ?? 'gone' }))
  })
}

export function linesChanged(checkout, from, to) {
  return Object.entries(reposOf(checkout)).reduce((sum, [repo, where]) => {
    if (!from[repo]) return Infinity
    return sum + git(where, 'diff', '--numstat', from[repo], to[repo]).split('\n').filter(Boolean)
      .reduce((lines, line) => { const [added, gone] = line.split('\t'); return lines + (added === '-' ? Infinity : Number(added) + Number(gone)) }, 0)
  }, 0)
}

/** The newest official version this computer knows; null when there is none to compare with. */
export function officialIn(checkout) {
  const remote = (tryGit(checkout, 'remote', '-v') ?? '').split('\n').map(line => line.split(/\s+/)).find(([, url]) => OFFICIAL.test(url ?? ''))
  return remote ? tryGit(checkout, 'rev-parse', '--verify', '-q', `refs/remotes/${remote[0]}/main`) : null
}

/** The protected ones of them. What is just as in the official version was looked at there, and is no change of this person's. */
export function protectedOf(checkout, changed, { from, to, isOfficial }) {
  const repos = reposOf(checkout)
  const official = isOfficial ? null : officialIn(checkout)
  // What ship.json has run at a ship, now or before.
  const commands = [from, to].flatMap((version) => {
    const { text } = settingsTextOf(checkout, version)
    try { const { check, tell } = JSON.parse(text ?? '{}'); return [check, tell].filter(one => typeof one === 'string') } catch { return [] }
  })
  const owned = [...new Set([from.app, to.app].flatMap(commit => ownedIn(show(checkout, commit, '.github/CODEOWNERS'))))]
  return changed.filter(({ repo, file, blob }) => {
    const heads = [from[repo], to[repo]].map(commit => show(repos[repo], commit, file).slice(0, 3000))
    if (!isProtected({ repo, file, heads, owned, commands })) return false
    return !(repo === 'app' && official && (tryGit(repos.app, 'rev-parse', '--verify', '-q', `${official}:${file}`) ?? 'gone') === blob)
  })
}

/** `ship.json`, as it is in this version: a private repository's, the person's own first. */
export function settingsTextOf(checkout, version) {
  const repos = reposOf(checkout)
  const inOrder = Object.keys(version).filter(repo => repo !== 'app').sort((one, other) => (other === 'my-tabs') - (one === 'my-tabs'))
  for (const repo of inOrder) { const text = show(repos[repo], version[repo], 'ship.json'); if (text) return { text, repo } }
  return { text: null, repo: null }
}

export const lastCommitAt = (checkout, version) => Math.max(...Object.entries(reposOf(checkout)).map(([repo, where]) => Number(git(where, 'show', '-s', '--format=%ct', version[repo])) * 1000))
export const titlesSince = (checkout, from, to) => Object.entries(reposOf(checkout)).flatMap(([repo, where]) => (from?.[repo] ? git(where, 'log', '--no-merges', '--format=%s', `${from[repo]}..${to[repo]}`).split('\n').filter(Boolean) : []))

/**
 * The tool's own copy of the code, on exactly these commits. It builds there, so nothing half-written gets into an app,
 * and nobody has to stop working. Packages are links to the checkout's. What a build left behind is put back first.
 */
export function standOn(checkout, place, version) {
  for (const [repo, from] of Object.entries(reposOf(checkout))) {
    if (!version[repo]) continue
    const to = repo === 'app' ? place : join(place, TABS, repo)
    if (!existsSync(join(to, '.git'))) {
      tryGit(from, 'worktree', 'prune')
      mkdirSync(dirname(to), { recursive: true })
      git(from, 'worktree', 'add', '-q', '--detach', to, version[repo])
    } else {
      git(to, 'reset', '-q', '--hard')
      git(to, 'checkout', '-q', '--detach', version[repo])
      git(to, 'clean', '-fdq', '-e', 'node_modules')
    }
  }
  for (const at of PACKAGES) {
    if (!existsSync(join(place, at)) && existsSync(join(checkout, at))) symlinkSync(realpathSync(join(checkout, at)), join(place, at))
  }
  return place
}
