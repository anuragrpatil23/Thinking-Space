// @vitest-environment node
// What `thinkspc drawing` writes, cut off at every step. A drawing's source is written once and
// then trusted: half of one, taken for whole, is built over the finished page, the last whole copy.

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { afterAll, beforeEach, expect, it, vi } from 'vitest'

const disk = await vi.hoisted(async () => {
  const real = await vi.importActual<typeof import('node:fs')>('node:fs')
  const { tmpdir } = await vi.importActual<typeof import('node:os')>('node:os')
  const { createPowerCutBlock } = await import('./helpers/powerCutBlock')
  return { home: real.realpathSync(real.mkdtempSync(`${tmpdir()}/drawing-tools-`)), ...createPowerCutBlock(real) }
})
vi.mock('fs', () => ({ ...disk.fs, default: disk.fs }))
vi.mock('fs/promises', () => ({ ...disk.promises, default: disk.promises }))

import { createDrawingToolsBlock } from '@/services/lego_blocks/integrations/drawingToolsBlock'

const at = (name: string) => `${disk.home}/vault/${name}`
const PAGE = '<!doctype html><title>Engine</title><script src="data.js"></script><script>draw(DATA)</script><p>the end</p>\n'
const DATA = 'const DATA = [1, 2, 3] // the end\n'
const FINISHED = at('physics/engine.html')
const SOURCE = at('.html-parts/engine/engine.html')
const tools = () => createDrawingToolsBlock(at(''))
const adopt = () => tools().adopt({ name: FINISHED })
const build = () => tools().build({ name: 'engine', to: at('physics') })

beforeEach(() => {
  rmSync(at(''), { recursive: true, force: true })
  mkdirSync(at('physics'), { recursive: true })
  writeFileSync(FINISHED, PAGE)
  writeFileSync(at('physics/data.js'), DATA)
})
afterAll(() => rmSync(disk.home, { recursive: true, force: true }))

it('a page adopted has a whole source, with what it uses, or none', async () => {
  const steps = await disk.cutAt(Infinity, adopt)
  expect(steps).toBeGreaterThan(0)
  for (let nth = 1; nth <= steps; nth += 1) {
    rmSync(at('.html-parts'), { recursive: true, force: true })
    await disk.cutAt(nth, adopt)
    if (existsSync(SOURCE)) {
      expect(readFileSync(SOURCE, 'utf-8'), `cut at step ${nth} of ${steps}`).toBe(PAGE)
      expect(readFileSync(at('.html-parts/engine/data.js'), 'utf-8'), `cut at step ${nth} of ${steps}`).toBe(DATA)
    }
    expect(readFileSync(FINISHED, 'utf-8')).toBe(PAGE)
  }
})

it('a file put back into a source is whole or not there', async () => {
  await adopt()
  await build()
  const built = readFileSync(FINISHED, 'utf-8')
  const lost = at('.html-parts/engine/data.js')
  rmSync(lost)
  const steps = await disk.cutAt(Infinity, adopt)
  const back = readFileSync(lost, 'utf-8')
  expect(back.trim()).toBe(DATA.trim())
  for (let nth = 1; nth <= steps; nth += 1) {
    rmSync(lost, { force: true })
    await disk.cutAt(nth, adopt)
    if (existsSync(lost)) expect(readFileSync(lost, 'utf-8'), `cut at step ${nth} of ${steps}`).toBe(back)
    expect(readFileSync(FINISHED, 'utf-8')).toBe(built)
  }
})

it('a page built again is the old one or the new one', async () => {
  await adopt()
  await build()
  const old = readFileSync(FINISHED, 'utf-8')
  writeFileSync(SOURCE, PAGE.replace('Engine', 'New engine'))
  const steps = await disk.cutAt(Infinity, build)
  const built = readFileSync(FINISHED, 'utf-8')
  expect(built).toContain('New engine')
  for (let nth = 1; nth <= steps; nth += 1) {
    writeFileSync(FINISHED, old)
    await disk.cutAt(nth, build)
    expect([old, built], `cut at step ${nth} of ${steps}`).toContain(readFileSync(FINISHED, 'utf-8'))
  }
})
