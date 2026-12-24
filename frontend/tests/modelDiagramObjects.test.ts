// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import * as THREE from 'three'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { parseModelSpecBlock, type ModelValues } from '@/services/lego_blocks/units/modelDiagramFormatBlock'
import { layoutModelDiagramBlock } from '@/services/lego_blocks/units/modelDiagramLayoutBlock'
import { createModelDiagramObjectsBlock } from '@/services/lego_blocks/units/modelDiagramObjectsBlock'
import { MODEL_DIAGRAM_START_STATE_BLOCK } from '@/services/lego_blocks/units/modelDiagramSceneBlock'

// What the layout says, as three.js objects: one mesh for all tiles, the theme's colours, and nothing left over.

const at = (file: string) => readFileSync(join(__dirname, 'fixtures/model-diagram-engine', file), 'utf8')
const parsed = parseModelSpecBlock(at('gpt-2.model.yaml'))
if (!parsed.ok) throw new Error('fixture spec')
const scene = layoutModelDiagramBlock(parsed.value, JSON.parse(at('values/sky.json')) as ModelValues, MODEL_DIAGRAM_START_STATE_BLOCK)
const step = scene.stops.find(one => one.detail.length > 0)!

beforeEach(() => {
  HTMLCanvasElement.prototype.getContext = (() => new Proxy({}, { get: () => () => {}, set: () => true })) as never
  // jsdom does not look a token up: --c1 is red here, and the rest grey
  vi.stubGlobal('getComputedStyle', (probe: HTMLElement) => ({ color: probe.style.color === 'var(--c1)' ? 'rgb(255, 0, 0)' : 'rgb(90, 90, 90)' }))
})
afterEach(() => { vi.unstubAllGlobals() })
const made = () => { const objects = createModelDiagramObjectsBlock(THREE as never); objects.readTokens(document.body); return objects }

it('makes every tile of every grid in one mesh, where the layout put it', () => {
  const objects = made()
  objects.build(scene)
  const { tiles, tileStarts, sprites } = objects.state
  expect(tiles!.count).toBe(scene.grids.reduce((sum, grid) => sum + grid.nR * grid.nC, 0))
  const grid = scene.grids[1], place = new THREE.Matrix4()
  tiles!.getMatrixAt(tileStarts[1], place)
  expect(place.elements[12]).toBeCloseTo(grid.cx - (grid.nC - 1) / 2 * grid.p)
  expect(place.elements[14] * 2).toBeCloseTo(grid.heights[0])
  expect(sprites.map(one => one.stop)).toEqual(scene.sprites.map(one => one.stop))
})

it('colours a surface by height, and lets it be picked', () => {
  const objects = made(), sheet = { key: 's', c: [0, 0, 0] as [number, number, number], w: 2, d: 2, nx: 2, ny: 2, heights: [0, 0, 1, 1], colors: { low: 'c1', high: 'c2' }, opacity: 1, mesh: true, pick: { stop: 'q' } }
  objects.build({ ...scene, surfaces: [sheet] as never })
  const { mesh } = objects.state.pickSheets[0], colours = mesh.geometry.attributes.color.array
  expect(colours[0]).toBeGreaterThan(colours[1])
  expect(colours.length).toBe(mesh.geometry.attributes.position.count * 3)
})

it('builds anew in place of the last, and lets everything go', () => {
  const objects = made()
  objects.build(scene)
  const count = objects.root.children.length, gone = vi.fn()
  objects.state.tiles!.addEventListener('dispose', gone)
  objects.build(scene)
  expect([objects.root.children.length, gone.mock.calls.length]).toEqual([count, 1])
  objects.build(null)
  expect([objects.root.children.length, objects.state.tiles, objects.state.sprites]).toEqual([0, null, []])
  objects.dispose()
})

it('draws the focused step in dashes and dots, and nothing without one', () => {
  const objects = made()
  expect(objects.buildDetail(scene, null)).toBe(false)
  expect(objects.buildDetail(scene, step.id)).toBe(true)
  expect(objects.state.pulses.length).toBe(step.detail.length + (step.out ? 1 : 0))
  expect(objects.state.plines.length).toBe(objects.state.pulses.length)
})
