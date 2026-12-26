// @vitest-environment node
import { fork } from 'node:child_process'
import fs from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
// @ts-expect-error a plain script, no types
import { leftBehind, stillLoading, whatStands } from '../scripts/test-pool/left-behind.mjs'
// @ts-expect-error a plain script, no types
import { tell } from '../scripts/test-pool/pool.mjs'

it('a program that is gone while it is being answered does not end the whole run', async () => {
  const child = fork('-e', [], { execArgv: ['-e', 'setInterval(() => {}, 1000)', '--'], stdio: ['ignore', 'ignore', 'ignore', 'ipc'], serialization: 'advanced' } as never)
  const failed = vi.fn()
  child.on('error', failed)
  await new Promise(done => child.once('spawn', done))
  const gone = new Promise(done => child.once('exit', done))
  child.kill('SIGKILL')
  // As on a busy Mac: it is gone, and nobody has been told yet
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200)
  expect(child.connected).toBe(true)
  tell(child, 'an answer')
  await gone
  await new Promise(done => setTimeout(done, 20))
  expect(failed).not.toHaveBeenCalled()
})

// The program that ran a test file takes the next one only when this says nothing is left (scripts/test-pool/).
describe('what a test file leaves in its program', () => {
  const back: (() => void)[] = []
  afterEach(() => { for (const undo of back.splice(0)) undo() })
  const after = async (does: () => void, { modules = [] as string[], asked = (): boolean => false } = {}) => {
    const before = whatStands()
    await leftBehind(before, new Map(), () => false) // the first file's: what vitest itself puts in is taken as given
    does()
    return leftBehind(before, new Map(modules.map(name => [name, {}])), asked)
  }

  it('is nothing after a file that cleaned up, and a global it only added is taken away', async () => {
    expect(await after(() => { (globalThis as Record<string, unknown>).madeUp = 1 })).toBeNull()
    expect('madeUp' in globalThis).toBe(false)
  })
  it('takes back what was stubbed through vitest', async () => {
    const { fetch } = globalThis
    expect(await after(() => { vi.stubGlobal('fetch', () => 1); vi.stubEnv('MADE_UP', 'x'); vi.useFakeTimers() })).toBeNull()
    expect([globalThis.fetch === fetch, process.env.MADE_UP, vi.isFakeTimers()]).toEqual([true, undefined, false])
  })
  it('forgets a spy, which would else be put back once more over what the next file has there', async () => {
    const page = { listen: () => 'this page' }
    expect(await after(() => { vi.spyOn(page, 'listen') })).toBeNull()
    page.listen = () => 'the next page'
    vi.restoreAllMocks()
    expect(page.listen()).toBe('the next page')
  })
  it.each<[string, string, () => void]>([
    ['a global put in place of another', 'fetch', () => { const real = globalThis.fetch; back.push(() => { globalThis.fetch = real }); globalThis.fetch = (() => 1) as never }],
    ['a method given to every list', 'Array.prototype: madeUp', () => { Object.defineProperty(Array.prototype, 'madeUp', { value: 1, configurable: true }); back.push(() => { delete (Array.prototype as unknown as Record<string, unknown>).madeUp }) }],
    ['a function of Node put in place of its own', 'fs: readFileSync', () => { const real = fs.readFileSync; back.push(() => { fs.readFileSync = real }); fs.readFileSync = (() => '') as never }],
    ['the environment', 'MADE_UP', () => { process.env.MADE_UP = 'x'; back.push(() => { delete process.env.MADE_UP }) }],
    ['a listener on the program', 'listeners', () => { const hear = () => {}; process.on('SIGUSR2', hear); back.push(() => process.off('SIGUSR2', hear)) }],
    ['a timer that still runs', 'Timeout', () => { const timers = [1, 2, 3].map(() => setInterval(() => {}, 1000)); back.push(() => timers.forEach(clearInterval)) } /* three: vitest's own come and go here */],
  ])('names %s', async (_, word, does) => {
    expect(await after(does)).toContain(word)
  })
  it('names a package it does not know, and a module that is still being loaded', async () => {
    expect(await after(() => {}, { modules: [join('/x/node_modules/@made/up/index.js')] })).toBe('package @made/up')
    expect(await after(() => {}, { modules: ['/x/node_modules/react/index.js'] })).toBeNull()
    expect(await after(() => {}, { asked: () => true })).toContain('module')
  })
  it('names what was still being loaded when the page went: it would keep Node\'s own words for the page', () => {
    expect(stillLoading(new Map([['/a.ts', { evaluated: true }], ['/mocked.ts', {}]]))).toBeNull()
    expect(stillLoading(new Map([['/a.ts', { evaluated: true }], ['/view.js', { evaluated: false }]]))).toBe('/view.js')
  })
})
