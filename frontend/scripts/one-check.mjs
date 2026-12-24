// The full check keeps every core of a computer busy for a minute or two, and several agents work on one
// computer: each in its own worktree, each checking, often the very same commits one after another. So a
// check waits for the one that runs, and commits that have passed here are not checked again.

import { execFileSync } from 'node:child_process'
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync, writeSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const PLACE = join(homedir(), '.cache/thinking-space-check')
/** Some tests read what changes without a commit: the person's own files, the day. So a pass is good for half a day. */
const GOOD_FOR_MS = 12 * 60 * 60_000

const git = (folder, ...words) => execFileSync('git', ['-C', folder, ...words], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()

/** The commits that stand here, one for each repository; null while anything is not committed, for then no name says what was checked. */
export function whatStandsHere(folders) {
  try {
    const heads = folders.map((folder) => {
      if (!existsSync(join(folder, '.git'))) return 'none'
      if (git(folder, 'status', '--porcelain')) throw new Error('not committed')
      return git(folder, 'rev-parse', '--short=12', 'HEAD')
    })
    return heads.join('-')
  } catch { return null }
}

export function passedBefore(what, { place = PLACE, now = Date.now() } = {}) {
  if (!what) return null
  try {
    const pass = JSON.parse(readFileSync(join(place, `${what}.json`), 'utf-8'))
    return now - pass.at < GOOD_FOR_MS && now >= pass.at ? pass : null
  } catch { return null }
}

export function rememberPass(what, folder, { place = PLACE, now = Date.now() } = {}) {
  if (!what) return
  mkdirSync(place, { recursive: true })
  const file = join(place, `${what}.json`)
  writeFileSync(`${file}.${process.pid}`, JSON.stringify({ at: now, folder }))
  renameSync(`${file}.${process.pid}`, file)
}

const lives = (pid) => { try { process.kill(pid, 0); return true } catch (error) { return error.code === 'EPERM' } }

/** Waits until no other check runs on this computer, first come, first served. One that was killed leaves its file behind: its process is gone, so it does not count. */
export async function waitForTurn(folder, { place = PLACE, every = 1000, say = console.log } = {}) {
  mkdirSync(place, { recursive: true })
  const file = join(place, 'running')
  const mine = `waits-${String(Date.now()).padStart(15, '0')}-${process.pid}`
  writeFileSync(join(place, mine), '')
  const noLongerWaits = () => rmSync(join(place, mine), { force: true })
  process.once('exit', noLongerWaits)
  let told = false
  for (;;) {
    const first = readdirSync(place).filter((name) => name.startsWith('waits-')).sort().find((name) => {
      const waits = lives(Number(name.split('-')[2]))
      if (!waits) rmSync(join(place, name), { force: true })
      return waits
    })
    if (first && first !== mine && !existsSync(file)) { await new Promise((done) => setTimeout(done, every)); continue }
    try {
      const handle = openSync(file, 'wx')
      writeSync(handle, JSON.stringify({ pid: process.pid, folder }))
      closeSync(handle)
      noLongerWaits()
      const leave = () => { try { if (JSON.parse(readFileSync(file, 'utf-8')).pid === process.pid) rmSync(file) } catch { /* gone already */ } }
      process.once('exit', leave)
      for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) process.once(signal, () => process.exit(code))
      return leave
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
    }
    let other = null
    try { other = JSON.parse(readFileSync(file, 'utf-8')) } catch { /* being written, or gone */ }
    const isLeft = other ? !lives(other.pid) : ageOf(file) > 10_000
    if (isLeft) { rmSync(file, { force: true }); continue }
    if (other && !told) { told = true; say(`waiting for the check that runs in ${other.folder}`) }
    await new Promise((done) => setTimeout(done, every))
  }
}
function ageOf(file) { try { return Date.now() - statSync(file).mtimeMs } catch { return 0 } }
