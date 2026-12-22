import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
// @ts-expect-error a plain Node script, without types
import { bundleEngines } from '../scripts/bundle-engines.mjs'
import { createEnginePaceBlock } from '../electron/src/lego_blocks/enginePaceBlock'
import { createEnginesBlock, parseEngineIndexBlock, type EngineEntryBlock } from '../electron/src/lego_blocks/enginesBlock'
import type { EngineToolsBlock } from '../electron/src/lego_blocks/engineTypesBlock'

vi.mock('electron', () => ({ app: {}, safeStorage: {}, BrowserWindow: class {}, session: {} }))

const plants: EngineEntryBlock = { id: 'plants', label: 'Plants', does: 'Reads the soil sensor.', why: 'It is on a serial port.', asks: true }

function rig({ entries = [plants], agreed = {}, yes = true }: { entries?: EngineEntryBlock[]; agreed?: Record<string, string>; yes?: boolean } = {}) {
  const load = vi.fn(() => ({ default: { start: () => ({ read: async (pot: unknown) => `wet ${String(pot)}` }) } }))
  const ask = vi.fn(async () => yes)
  const keepAgreed = vi.fn()
  return { engines: createEnginesBlock({ entries, load, ask, keepAgreed, agreed, tools: () => ({}) as EngineToolsBlock }), load, ask, keepAgreed }
}

describe('engines', () => {
  it('runs nothing of a tab\'s engine until the person says yes', async () => {
    const { engines, load, keepAgreed } = rig()
    expect(engines.list()).toEqual([{ id: 'plants', label: 'Plants', does: 'Reads the soil sensor.', on: false }])
    await expect(engines.call('plants', 'read', 1)).rejects.toThrow(/not been allowed/)
    expect(load).not.toHaveBeenCalled()
    expect(await engines.turnOn('plants')).toBe(true)
    expect(keepAgreed).toHaveBeenCalledWith({ plants: 'Reads the soil sensor.' })
    expect(await engines.call('plants', 'read', 1)).toBe('wet 1')
    engines.turnOff('plants')
    await expect(engines.call('plants', 'read', 1)).rejects.toThrow(/not been allowed/)
  })

  it('stays off on a no, and asks one question at a time', async () => {
    const { engines, ask, keepAgreed } = rig({ yes: false })
    expect(await Promise.all([engines.turnOn('plants'), engines.turnOn('plants')])).toEqual([false, false])
    expect(ask).toHaveBeenCalledTimes(1)
    expect(keepAgreed).not.toHaveBeenCalled()
    expect(engines.list()[0].on).toBe(false)
  })

  it('asks again when the engine says it does something else', () => {
    expect(rig({ agreed: { plants: 'Reads the soil sensor.' } }).engines.list()[0].on).toBe(true)
    expect(rig({ agreed: { plants: 'Something it said before.' } }).engines.list()[0].on).toBe(false)
  })

  it('answers only for an engine in the app and a call that engine offers', async () => {
    const { engines } = rig({ entries: [{ ...plants, asks: false }] })
    for (const id of ['other', '../plants', '__proto__', null]) await expect(engines.call(id, 'read', 1)).rejects.toThrow(/no such engine/)
    for (const name of ['constructor', 'toString', '__proto__', 'start', 7]) await expect(engines.call('plants', name, 1)).rejects.toThrow(/no such call/)
  })

  it('reads the index strictly: a bad id is dropped, and only a plain false skips the question', () => {
    const row = { label: 'A', does: 'b', why: 'c' }
    const rows = parseEngineIndexBlock(JSON.stringify([{ id: '../x', ...row, asks: false }, { id: 'one', ...row, asks: false }, { id: 'two', ...row }, { id: 'two', ...row, asks: false }, { id: 'three' }]))
    expect(rows.map(({ id, asks }) => [id, asks])).toEqual([['one', false], ['two', true]])
    expect(parseEngineIndexBlock(null)).toEqual([])
    expect(parseEngineIndexBlock('not json')).toEqual([])
  })
})

describe('an engine\'s tools', () => {
  it('takes one thing at a time, and what a person waits on before the background', async () => {
    const pace = createEnginePaceBlock(1)
    const done: string[] = []
    const work = (name: string) => async () => { done.push(name) }
    await Promise.all([pace(work('first')), pace(work('background')), pace(work('urgent'), true), pace(work('urgent 2'), true)])
    expect(done).toEqual(['first', 'urgent', 'urgent 2', 'background'])
  })

  it('lets go of work that hangs, and of work that fails', async () => {
    const pace = createEnginePaceBlock(1, { limitMs: 20, limitMessage: 'too slow' })
    await expect(pace(() => new Promise(() => {}))).rejects.toThrow('too slow')
    await expect(pace(async () => { throw new Error('no') })).rejects.toThrow('no')
    expect(await pace(async () => 'next')).toBe('next')
  })

  it('keeps a tab\'s stores apart from another tab\'s and from the app\'s', async () => {
    const { engineStoreFileBlock } = await import('../electron/src/lego_blocks/engineToolsBlock')
    expect(engineStoreFileBlock({ id: 'plants', asks: true }, 'login')).toBe('engine-plants-login.v1.json')
    expect(engineStoreFileBlock({ id: 'plants', asks: true }, 'github-source')).toBe('engine-plants-github-source.v1.json')
    expect(engineStoreFileBlock({ id: 'own', asks: false }, 'broker')).toBe('broker.v1.json')
    for (const name of ['github-source', 'tab-secrets', 'engine-plants-login', '../x']) expect(() => engineStoreFileBlock({ id: 'own', asks: false }, name)).toThrow()
  })
})

describe('building engines into the app', () => {
  const folders: string[] = []
  afterEach(() => { for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true }) })
  const base = (files: Record<string, string>) => {
    const root = mkdtempSync(join(tmpdir(), 'engines-'))
    folders.push(root)
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(join(root, 'src/personal_extension', path, '..'), { recursive: true })
      writeFileSync(join(root, 'src/personal_extension', path), text)
    }
    return { root, out: join(root, 'out') }
  }
  const engine = "export default {\n  label: 'Plants',\n  does: 'Reads the gardener\\'s sensor.',\n  why: \"The kit has no serial port.\",\n  start: () => ({ read: async () => 'wet' }),\n}\n"

  it('finds a tab\'s engine, never a starter\'s, and what it builds loads', async () => {
    const { root, out } = base({ 'my-tabs/plants/engine.ts': engine, 'example-tabs/starter-x/engine.ts': engine, 'thinkingspace-personal/engines/own/engine.ts': engine })
    expect(await bundleEngines({ base: root, out })).toEqual(['plants', 'own'])
    expect(parseEngineIndexBlock(readFileSync(join(out, 'engines.json'), 'utf-8'))).toEqual([
      { id: 'plants', label: 'Plants', does: "Reads the gardener's sensor.", why: 'The kit has no serial port.', asks: true },
      { id: 'own', label: 'Plants', does: "Reads the gardener's sensor.", why: 'The kit has no serial port.', asks: false },
    ])
    const built = createRequire(import.meta.url)(join(out, 'plants.cjs')) as { default: { start: () => { read: () => Promise<string> } } }
    expect(await built.default.start().read()).toBe('wet')
  })

  it('empties what an earlier build left, and stops at an engine that does not say why', async () => {
    const { root, out } = base({})
    mkdirSync(out, { recursive: true })
    writeFileSync(join(out, 'gone.cjs'), '')
    expect(await bundleEngines({ base: root, out })).toEqual([])
    expect(readdirSync(out)).toEqual(['engines.json'])
    const bad = base({ 'my-tabs/plants/engine.ts': engine.replace(/ {2}why.*\n/, '') })
    await expect(bundleEngines({ base: bad.root, out: bad.out })).rejects.toThrow(/plants/)
  })
})
