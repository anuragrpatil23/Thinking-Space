// @vitest-environment jsdom
import * as THREE from 'three'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createDrawingBlock, type DrawingHandshake, type DrawingOptions } from '@/services/lego_blocks/units/drawingKitBlock'

// The drawing kit's heart: its steps and the bar, the keys, a tap told from a drag, what moves, and what it offers whoever shows it.

let frames: FrameRequestCallback[] = []
let sizes: Array<(entries: unknown[]) => void> = []
let clock = 0
const run = (count = 3) => { for (let i = 0; i < count; i++) { const now = frames; frames = []; clock += 50; for (const frame of now) frame(clock) } }
class Seen { observe() {} disconnect() {} }
const stage = { w: 400, h: 200 }
const shown = () => (window as unknown as { drawing: Required<DrawingHandshake> }).drawing

function make(over: Partial<DrawingOptions> = {}) {
  const el = document.body.appendChild(document.createElement('div')), canvas = el.appendChild(document.createElement('canvas'))
  Object.defineProperties(el, { clientWidth: { get: () => stage.w }, clientHeight: { get: () => stage.h } })
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: stage.w, height: stage.h }) as DOMRect
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
  camera.position.set(0, 0, 10)
  camera.updateMatrixWorld()
  const renderer = { domElement: canvas, render: vi.fn(), setSize: vi.fn(), setPixelRatio: vi.fn() }
  const d = createDrawingBlock({ THREE: THREE as never, scene: new THREE.Scene(), camera, el, renderer: renderer as never, ...over })
  const bar = () => [...d.bar.querySelectorAll('button')]
  const tap = (x: number, y: number, to = [x, y]) => {
    canvas.dispatchEvent(Object.assign(new MouseEvent('pointerdown', { clientX: x, clientY: y }), { isPrimary: true }))
    canvas.dispatchEvent(new MouseEvent('pointerup', { clientX: to[0], clientY: to[1] }))
  }
  return { d, el, canvas, camera, renderer, bar, tap }
}
const thing = () => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2)); mesh.updateMatrixWorld(); return mesh }

beforeEach(() => {
  frames = []; sizes = []; stage.w = 400
  vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => frames.push(frame))
  vi.stubGlobal('cancelAnimationFrame', () => {})
  vi.stubGlobal('IntersectionObserver', Seen)
  vi.stubGlobal('ResizeObserver', class extends Seen { constructor(told: (entries: unknown[]) => void) { super(); sizes.push(told) } })
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, addListener() {} }))
  history.replaceState(null, '', '#')
})
afterEach(() => { document.body.replaceChildren(); Reflect.deleteProperty(window, 'drawing'); vi.unstubAllGlobals() })

it('goes through its steps by the bar, the keys and the address, and leaves each one', () => {
  const { d, bar } = make()
  const log: string[] = []
  const step = (name: string) => d.step(name, { text: `<b>${name}</b>`, enter: quick => log.push(`in ${name} ${quick}`), leave: () => log.push(`out ${name}`) })
  step('One'); step('Two things'); step('Three')
  run()
  expect([d.now, log]).toEqual([1, ['in One true']])
  expect([bar()[0].disabled, d.bar.querySelector('.kit-text')!.innerHTML, d.bar.querySelectorAll('option')[1].textContent]).toEqual([true, '<b>One</b>', '2 of 3  Two things'])
  bar()[1].click()
  expect([d.now, location.hash]).toEqual([2, '#step=2'])
  dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))
  expect([d.now, bar()[1].disabled]).toEqual([3, true])
  expect([d.go('two-things'), d.go('nowhere'), d.now]).toEqual([true, false, 2])
  expect(log.slice(-2)).toEqual(['out Three', 'in Two things false'])
  dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', metaKey: true }))
  expect(d.now).toBe(2)
})

it('what moves is finished at once by another step', async () => {
  const { d } = make({ links: false })
  d.step('One'); d.step('Two')
  run()
  const seen: number[] = []
  const done = d.animate(1, k => seen.push(k))
  run(2)
  expect(seen[seen.length - 1]).toBeLessThan(1)
  d.go(2)
  expect(seen[seen.length - 1]).toBe(1)
  await done
  expect(location.hash).toBe('')
})

it('a tap presses the nearest thing; a drag presses nothing', () => {
  const { d, tap } = make()
  const near = thing(), far = thing(), pressed: string[] = []
  far.position.z = -5; far.updateMatrixWorld()
  d.onTap(far, () => pressed.push('far'))
  d.onTap(near, () => pressed.push('near'))
  tap(200, 100, [230, 100])
  tap(5, 5)
  expect(pressed).toEqual([])
  tap(200, 100)
  expect(pressed).toEqual(['near'])
})

it('says what it holds: its steps, and the words of its things, shown by a tap', () => {
  const { d, tap } = make()
  d.step('One', { detail: 'words' })
  expect(shown().details).toBeUndefined()
  expect(d.detail(thing(), { title: 'The Heart!', text: 'beats' })).toBe('the-heart')
  d.details([{ title: 'All', text: 'of it' }])
  const told = vi.fn()
  addEventListener('drawing-detail', told, { once: true })
  tap(200, 100)
  expect([told.mock.calls.length, shown().shown]).toEqual([1, 'the-heart'])
  expect(shown().details).toEqual({ things: [{ id: 'the-heart', title: 'The Heart!', text: 'beats' }], sections: [{ title: 'All', text: 'of it' }] })
  expect(shown().moments).toEqual([{ name: 'One', detail: 'words' }])
})

it('fits the camera to its stage, and again the step it is on until a hand turns the drawing', () => {
  const look = vi.fn(() => null)
  const { d, camera, canvas, renderer } = make()
  expect(renderer.setSize).toHaveBeenLastCalledWith(400, 200)
  expect(camera.aspect).toBe(2)
  d.step('One', { look })
  run()
  const before = look.mock.calls.length
  stage.w = 800
  for (const told of sizes) told([])
  expect([camera.aspect, look.mock.calls.length > before]).toEqual([4, true])
  canvas.dispatchEvent(new MouseEvent('pointerdown'))
  const held = look.mock.calls.length
  for (const told of sizes) told([])
  expect(look).toHaveBeenCalledTimes(held)
  run()
  expect(renderer.render).toHaveBeenCalled()
})
