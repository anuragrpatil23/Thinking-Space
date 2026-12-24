// @vitest-environment node
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
// @ts-expect-error a plain script, no types
import { passedBefore, rememberPass, waitForTurn, whatStandsHere } from '../scripts/one-check.mjs'

let place: string
beforeEach(() => { place = mkdtempSync(join(tmpdir(), 'one-check-')) })
afterEach(() => rmSync(place, { recursive: true, force: true }))

describe('what passed', () => {
  it('is known by its commits, and not at all while something is not committed', () => {
    const git = (...words: string[]) => execFileSync('git', ['-C', place, '-c', 'user.name=T', '-c', 'user.email=t@example.com', ...words])
    git('init', '-q')
    writeFileSync(join(place, 'a'), '1')
    git('add', 'a')
    git('commit', '-qm', 'one')
    const one = whatStandsHere([place, join(place, 'not-here')])
    expect(one).toMatch(/^[0-9a-f]{12}-none$/)
    writeFileSync(join(place, 'b'), 'new')
    expect(whatStandsHere([place])).toBeNull()
    git('add', 'b')
    git('commit', '-qm', 'two')
    expect(whatStandsHere([place, join(place, 'not-here')])).not.toBe(one)
  })

  it('is remembered for half a day, for these commits only', () => {
    const hour = 60 * 60_000
    rememberPass('aaa-bbb', '/somewhere', { place, now: 100 * hour })
    expect(passedBefore('aaa-bbb', { place, now: 111 * hour })).toEqual({ at: 100 * hour, folder: '/somewhere' })
    expect(passedBefore('aaa-bbb', { place, now: 113 * hour })).toBeNull()
    expect(passedBefore('aaa-ccc', { place, now: 101 * hour })).toBeNull()
    expect(passedBefore(null, { place })).toBeNull()
  })
})

describe('one check at a time', () => {
  it('waits for the one that runs, says so once, and leaves nothing behind', async () => {
    const other = spawn('sleep', ['30'])
    writeFileSync(join(place, 'running'), JSON.stringify({ pid: other.pid, folder: '/other' }))
    const said: string[] = []
    let hasTurn = false
    const turn = waitForTurn('/here', { place, every: 20, say: (line: string) => said.push(line) }).then((leave: () => void) => { hasTurn = true; return leave })
    await new Promise((done) => setTimeout(done, 150))
    expect(hasTurn).toBe(false)
    expect(said).toEqual(['waiting for the check that runs in /other'])
    // Killed, as a stopped agent's check is: its file stays, and must hold up nobody.
    other.kill('SIGKILL')
    const leave = await turn
    expect(existsSync(join(place, 'running'))).toBe(true)
    leave()
    expect(existsSync(join(place, 'running'))).toBe(false)
  })

  it('goes to the one that has waited longest', async () => {
    const earlier = spawn('sleep', ['30'])
    writeFileSync(join(place, `waits-${String(Date.now() - 1000).padStart(15, '0')}-${earlier.pid}`), '')
    let hasTurn = false
    const turn = waitForTurn('/here', { place, every: 20, say: () => undefined }).then((leave: () => void) => { hasTurn = true; return leave })
    await new Promise((done) => setTimeout(done, 150))
    expect(hasTurn).toBe(false)
    earlier.kill('SIGKILL')
    ;(await turn)()
    expect(readdirSync(place)).toEqual([])
  })
})
