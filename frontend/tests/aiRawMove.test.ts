// @vitest-environment node
// The old folders of raw AI sessions, moved into the one of today at every start. What must never
// happen: a file is written over or gone, wherever the move is cut off.

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { afterAll, beforeEach, expect, it, vi } from 'vitest'

const disk = await vi.hoisted(async () => {
  const real = await vi.importActual<typeof import('node:fs')>('node:fs')
  const { tmpdir } = await vi.importActual<typeof import('node:os')>('node:os')
  const { createPowerCutBlock } = await import('./helpers/powerCutBlock')
  return { home: real.realpathSync(real.mkdtempSync(`${tmpdir()}/ai-raw-`)), ...createPowerCutBlock(real) }
})
vi.mock('fs', () => ({ ...disk.fs, default: disk.fs }))
vi.mock('fs/promises', () => ({ ...disk.promises, default: disk.promises }))
const electronMock = vi.hoisted(() => () => ({ app: { getPath: () => `${disk.home}/app` } }))
vi.mock('electron', electronMock)
vi.mock('../electron/node_modules/electron', electronMock)

import { migrateAiRawIntoAiActivityBlock, resolveWriteAiRawEnabledBlock } from '../electron/src/lego_blocks/vaultWritePrefsPersistenceBlock'

const vault = `${disk.home}/vault`
const put = (path: string, text: string) => { mkdirSync(dirname(`${vault}/${path}`), { recursive: true }); writeFileSync(`${vault}/${path}`, text) }
/** Every text in the vault, wherever it stands. */
const texts = (dir = vault): string[] => readdirSync(dir).flatMap(name => (statSync(`${dir}/${name}`).isDirectory() ? texts(`${dir}/${name}`) : [readFileSync(`${dir}/${name}`, 'utf-8')])).sort()
const move = () => migrateAiRawIntoAiActivityBlock(vault)

beforeEach(() => {
  for (const name of ['vault', 'app']) rmSync(`${disk.home}/${name}`, { recursive: true, force: true })
  mkdirSync(vault, { recursive: true })
})
afterAll(() => rmSync(disk.home, { recursive: true, force: true }))

const old = () => {
  put('ai-raw/raw/2026-01/a.json', 'a')
  put('ai-raw/raw/2026-01/both.json', 'both, the old one')
  put('ai_raw/raw/2026-01/b.json', 'b')
  put('ai-activity/raw-sessions/2026-01/both.json', 'both, the new one')
}

it('moves what is not there yet, and leaves what is there twice in both places', () => {
  old()
  const before = texts()
  move()
  expect(readdirSync(`${vault}/ai-activity/raw-sessions/2026-01`).sort()).toEqual(['a.json', 'b.json', 'both.json'])
  expect(readFileSync(`${vault}/ai-activity/raw-sessions/2026-01/both.json`, 'utf-8')).toBe('both, the new one')
  expect(readFileSync(`${vault}/ai-raw/raw/2026-01/both.json`, 'utf-8')).toBe('both, the old one')
  expect(existsSync(`${vault}/ai_raw`)).toBe(false)
  expect(texts()).toEqual(before)
})

it('loses nothing when it is cut off, and goes on at the next start', async () => {
  old()
  const before = texts()
  const steps = await disk.cutAt(Infinity, move)
  expect(steps).toBeGreaterThan(1)
  for (let nth = 1; nth <= steps; nth += 1) {
    rmSync(vault, { recursive: true, force: true })
    old()
    await disk.cutAt(nth, move)
    expect(texts(), `cut at step ${nth} of ${steps}`).toEqual(before)
    move()
    expect(existsSync(`${vault}/ai-activity/raw-sessions/2026-01/b.json`), `cut at step ${nth} of ${steps}`).toBe(true)
  }
})

it('while the choice cannot be read, writes nothing and keeps the choice', async () => {
  put('ai-activity/raw-sessions/2026-01/a.json', 'a')
  expect(resolveWriteAiRawEnabledBlock(vault)).toBe(true)
  const file = `${disk.home}/app/state/vault-write-prefs.json`
  const before = readFileSync(file, 'utf-8')
  let isOn = true
  await disk.whileUnreadable(file, () => { isOn = resolveWriteAiRawEnabledBlock(vault) })
  expect(isOn).toBe(false)
  expect(readFileSync(file, 'utf-8')).toBe(before)
})
