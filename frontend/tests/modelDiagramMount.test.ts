// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ModelDiagramRendererEventsBlock } from '@/services/lego_blocks/integrations/modelDiagramRendererBlock'
import { mountModelDiagram, type ModelDiagramMountPropsBlock } from '@/services/lego_blocks/integrations/modelDiagramMountBlock'
import { parseModelSpecBlock, type ModelValues } from '@/services/lego_blocks/units/modelDiagramFormatBlock'
import type { ModelDiagramSceneBlock } from '@/services/lego_blocks/units/modelDiagramSceneBlock'

// The model diagram in its page: steps, picks, the input's numbers and the two looks. The drawing itself is stood in for.

const drawn = vi.hoisted(() => ({ events: null as unknown, scene: null as unknown, fails: false, fly: vi.fn(), dispose: vi.fn(), retheme: vi.fn() }))
vi.mock('@/services/lego_blocks/integrations/modelDiagramRendererBlock', () => ({
  createModelDiagramRendererBlock: (...given: unknown[]) => {
    if (drawn.fails) throw new Error('no WebGL')
    drawn.events = given[3]
    return { setScene: (scene: unknown) => { drawn.scene = scene }, flyTo: drawn.fly, dispose: drawn.dispose, retheme: drawn.retheme, zoom: () => {}, run: () => {}, stats: () => ({ drawCalls: 1 }), labelRects: () => [] }
  },
}))
const at = (file: string) => readFileSync(join(__dirname, 'fixtures/model-diagram-engine', file), 'utf8')
const parsed = parseModelSpecBlock(at('gpt-2.model.yaml'))
if (!parsed.ok) throw new Error('fixture spec')
const spec = parsed.value
const sky = JSON.parse(at('values/sky.json')) as ModelValues

const events = () => drawn.events as Required<ModelDiagramRendererEventsBlock>
const scene = () => drawn.scene as ModelDiagramSceneBlock
let host: HTMLElement
const mount = (over: Partial<ModelDiagramMountPropsBlock> = {}) => mountModelDiagram(host, { spec, inputs: ['sky'], step: 0, loadValues: async () => sky, ...over })
const button = (name: string) => [...host.querySelectorAll('button')].find(one => (one.getAttribute('aria-label') ?? one.textContent) === name || one.textContent === name)!

beforeEach(() => { host = document.body.appendChild(document.createElement('div')) })
afterEach(() => { host.remove(); drawn.fails = false; vi.clearAllMocks() })

it('walks the steps, and tells its host only of its own moves', () => {
  const onStep = vi.fn()
  const view = mount({ onStep })
  expect(button('Previous step').disabled).toBe(true)
  button('Next step').click()
  expect(onStep.mock.calls).toEqual([[1, undefined]])
  expect(button('Previous step').disabled).toBe(true)
  button('Next step').click()
  expect(onStep).toHaveBeenCalledTimes(2)
  view.setStep(1)
  expect(onStep).toHaveBeenCalledTimes(2)
  button('The whole model').click()
  expect(onStep).toHaveBeenLastCalledWith(0, undefined)
})

it('fetches the numbers after the first frame, once, and keeps the row inside them', async () => {
  const loadValues = vi.fn(async () => sky), onSelection = vi.fn(), onReady = vi.fn()
  mount({ loadValues, onSelection, onReady })
  expect(loadValues).not.toHaveBeenCalled()
  events().onFirstFrame()
  events().onFirstFrame()
  expect(onReady).toHaveBeenCalled()
  await vi.waitFor(() => expect(scene().tokens.length).toBeGreaterThan(0))
  expect(loadValues).toHaveBeenCalledTimes(1)
  const last = onSelection.mock.lastCall![0]
  expect(last).toMatchObject({ focus: null, input: 'sky', sel: {} })
  expect(last.t).toBeLessThan(sky.prompt_tokens ?? sky.tokens.length)
})

it('a pick flies to its step; a standalone page opens the bar\'s numbers, the app only on asking', () => {
  for (const appearance of ['page', 'app'] as const) {
    const onPickBlock = vi.fn(), onSelection = vi.fn()
    const view = mount({ values: { sky }, appearance, onPickBlock, onSelection })
    const grid = scene().grids.find(one => one.pick && !one.pick.sel && !one.pick.cells && !one.pick.rows)!
    events().onPick(grid, 1, 2)
    expect(onPickBlock).toHaveBeenCalledTimes(1)
    expect(onSelection.mock.lastCall![0].focus).toBe(grid.pick!.stop)
    const card = host.querySelector<HTMLElement>('.card.open')!
    expect(card.hidden).toBe(appearance === 'app')
    if (appearance === 'app') { button('Numbers').click(); expect(card.hidden).toBe(false) }
    card.querySelector('button')!.click()
    expect(card.hidden).toBe(true)
    view.dispose()
  }
})

it('takes choices from outside, asks for its host\'s details, and leaves nothing behind', () => {
  const onDetail = vi.fn(), onSelection = vi.fn()
  const view = mount({ inputs: ['sky', 'sea'], values: { sky, sea: sky }, onDetail, onSelection, detail: { label: 'The prompt', keys: ['a'] } })
  view.select({ input: 'sea', t: 1, sel: { a: 3, b: 4 } })
  expect(onSelection.mock.lastCall![0]).toMatchObject({ input: 'sea', t: 1, sel: { a: 3, b: 4 } })
  view.select({ sel: { b: null }, input: 'nowhere' })
  expect(onSelection.mock.lastCall![0]).toMatchObject({ input: 'sea', sel: { a: 3 } })
  button('The prompt').click()
  expect(onDetail).toHaveBeenCalledTimes(1)
  const stop = scene().stops[0].id
  events().onPickSlab({ stop, sel: { key: 'b', value: 0 } })
  expect(onDetail).toHaveBeenCalledTimes(1)
  events().onPickSlab({ stop, sel: { key: 'a', value: 0 } })
  expect(onDetail).toHaveBeenCalledTimes(2)
  view.dispose()
  expect([host.innerHTML, host.className, drawn.dispose.mock.calls.length]).toEqual(['', '', 1])
})

it('keeps the words when the drawing cannot start', async () => {
  drawn.fails = true
  const loadValues = vi.fn(async () => sky)
  mount({ loadValues })
  expect(host.textContent).toContain('The 3D drawing could not start in this view.')
  expect(loadValues).toHaveBeenCalledTimes(1)
  button('Next step').click()
  expect(host.querySelector('.under')!.textContent).toContain('Step 1 of 17')
})
