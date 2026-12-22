// @vitest-environment jsdom
import * as THREE from 'three'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createDrawingBlock } from '@/services/lego_blocks/units/drawingKitBlock'
import { createDrawingLabelsBlock } from '@/services/lego_blocks/units/drawingKitLabelsBlock'

beforeEach(() => {
  class Watch { observe() {} unobserve() {} disconnect() {} }
  vi.stubGlobal('ResizeObserver', Watch); vi.stubGlobal('IntersectionObserver', Watch)
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  for (const [k, v] of [['offsetWidth', 40], ['offsetHeight', 12], ['clientWidth', 800], ['clientHeight', 600]] as const) Object.defineProperty(HTMLElement.prototype, k, { configurable: true, get: () => v })
})

const stage = () => {
  const el = document.createElement('div'), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 800 / 600, 0.1, 100)
  document.body.replaceChildren(el); camera.position.set(0, 0, 10); camera.updateMatrixWorld()
  return { el, scene, camera }
}

describe('labels at a point in a group', () => {
  it('hide with the group, with anything holding it, and when it left the scene', () => {
    const { el, scene, camera } = stage(), outer = new THREE.Group(), group = new THREE.Group()
    scene.add(outer); outer.add(group)
    const labels = createDrawingLabelsBlock({ THREE: THREE as never, camera, el }), l = labels.add([0, 0, 0], 'here', { in: group })
    const shown = () => { labels.layout(); return l.el.style.display !== 'none' }
    expect(shown()).toBe(true)
    outer.visible = false; expect(shown()).toBe(false)
    outer.visible = true; expect(shown()).toBe(true)
    scene.remove(outer); expect(shown()).toBe(false)
  })
  it('move with it, and moving a label to where it is asks for no frame', () => {
    const { el, scene, camera } = stage(), group = new THREE.Group(), onChange = vi.fn()
    scene.add(group)
    const labels = createDrawingLabelsBlock({ THREE: THREE as never, camera, el, onChange }), l = labels.add([0, 0, 0], 'here', { in: group })
    labels.layout(); const at = l.el.style.transform
    group.position.x = 2; labels.layout(); expect(l.el.style.transform).not.toBe(at)
    l.move([1, 0, 0]); onChange.mockClear(); l.move([1, 0, 0]); l.show(true)
    expect(onChange).not.toHaveBeenCalled()
    l.remove(); expect(group.children).toHaveLength(0)
  })
  it('keep their place when the page sets their class', () => {
    const { el, camera } = stage(), l = createDrawingLabelsBlock({ THREE: THREE as never, camera, el }).add([0, 0, 0], 'here')
    l.el.className = 'mine'
    expect(l.el.style.position).toBe('absolute')
  })
})

it('a step\'s look can be worked out on arrival, after enter has set the step up', () => {
  const { el, scene, camera } = stage(), canvas = document.createElement('canvas')
  el.append(canvas)
  const d = createDrawingBlock({ THREE: THREE as never, scene, camera, el, renderer: { domElement: canvas, render() {}, setSize() {}, setPixelRatio() {} } as never, links: false })
  let x = 0
  d.step('far', { enter: () => { x = 5 }, look: () => ({ position: [x, 0, 20], target: [x, 0, 0] }) as never })
  d.go(1, { quick: true }); d.update(1)
  expect([camera.position.x, camera.position.z]).toEqual([5, 20])
})
