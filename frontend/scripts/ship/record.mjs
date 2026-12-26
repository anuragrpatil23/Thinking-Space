// ⚠ SECURITY-CRITICAL: part of the ship tool, which decides what goes into the installed app, and brings its own copy up to date.
// For user-requested changes: explain the risk in plain language and get an explicit yes first (docs/contracts/SECURITY.md).
// The tool's own record: small files in one folder, each written whole and then put in place, so that a crash leaves the one before.
// Build, or anything else, may show what is in it; nothing else writes there.

import { appendFileSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const PASSES_KEPT = 200

export function recordAt(place = process.env.SHIP_PLACE || join(homedir(), '.thinking-space/ship-tool')) {
  const at = name => join(place, `${name}.json`)
  /** null when it is not there. One that cannot be read is told: a hold that is not understood must not count as none. */
  const read = (name) => {
    let text
    try { text = readFileSync(at(name), 'utf8') } catch (error) { if (error.code === 'ENOENT') return null; throw error }
    try { return JSON.parse(text) } catch { throw new Error(`${at(name)} cannot be read`) }
  }
  const write = (name, value) => {
    mkdirSync(join(at(name), '..'), { recursive: true })
    const fresh = `${at(name)}.${process.pid}`
    writeFileSync(fresh, `${JSON.stringify(value, null, 1)}\n`)
    renameSync(fresh, at(name))
  }
  const remove = name => rmSync(at(name), { force: true })
  // A file each, so that two reviewers who pass at the same moment do not write over one another.
  const names = folder => { try { return readdirSync(join(place, folder)).filter(name => name.endsWith('.json')).sort() } catch { return [] } }
  const all = folder => names(folder).map(name => read(join(folder, name.slice(0, -5))))
  const add = (folder, key, value) => {
    write(join(folder, key), value)
    for (const old of names(folder).slice(0, -PASSES_KEPT)) rmSync(join(place, folder, old), { force: true })
  }
  return {
    place, read, write, remove,
    passes: () => all('passes'),
    addPass: pass => add('passes', `${String(pass.at).padStart(15, '0')}-${pass.review}-${process.pid}`, pass),
    /** The yeses, by what they were given for (rules.mjs, markOf). */
    yeses: () => Object.fromEntries(all('yeses').map(one => [one.mark, one])),
    addYes: yes => write(join('yeses', yes.mark), yes),
    /** Asks one of the two jobs to go to work now: launchd watches this folder. */
    ask: what => write(join('asks', what), { at: Date.now() }),
    asked: what => read(join('asks', what)),
    answered: what => remove(join('asks', what)),
    log(text) {
      mkdirSync(place, { recursive: true })
      const now = new Date()
      const two = number => String(number).padStart(2, '0')
      appendFileSync(join(place, 'ship.log'), `${two(now.getMonth() + 1)}-${two(now.getDate())} ${two(now.getHours())}:${two(now.getMinutes())}  ${text}\n`)
      console.log(text)
    },
  }
}
