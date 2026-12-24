// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useInfiniteCanvasBlock, type UseInfiniteCanvasOptions, type UseInfiniteCanvasResult } from '@/components/lego_blocks/hooks/shared/useInfiniteCanvasBlock'

// Moving and zooming the Home canvas: a screen of 800 by 600 whose corner is at 10, 20, over a world of 4500 by 3000.

let canvas: UseInfiniteCanvasResult
function Canvas(options: UseInfiniteCanvasOptions) {
  canvas = useInfiniteCanvasBlock(options)
  return (
    <div ref={canvas.containerRef} data-testid="canvas" data-canvas-backdrop="true">
      <button type="button">A tile's button</button>
      <div data-canvas-own-scroll>A list</div>
    </div>
  )
}
const start = (options: UseInfiniteCanvasOptions = {}) => render(<Canvas {...options} />).getByTestId('canvas')
/** Where the canvas is, to a thousandth. */
const at = () => [canvas.transform.x, canvas.transform.y, canvas.transform.scale].map(n => Math.round(n * 1000) / 1000)

/** jsdom has no PointerEvent: a mouse event that carries what the canvas reads. */
function pointer(target: Element, type: string, id: number, x: number, y: number, pointerType = 'mouse') {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 })
  Object.assign(event, { pointerId: id, pointerType })
  act(() => { target.dispatchEvent(event) })
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 10, top: 20, width: 800, height: 600 } as DOMRect)
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

it('opens with the part it was given in the middle, small enough to be seen whole', () => {
  start({ initialFocus: { worldX: 1000, worldY: 500, contentWidth: 1600, contentHeight: 600 } })
  expect(at()).toEqual([-75, 62.5, 0.475])
})

it('a wheel moves it, stops half a screen past the edge, and says which edge', () => {
  const edges = vi.fn()
  const el = start({ onEdgeHit: edges })
  act(() => canvas.centerOnWorld(1000, 1000))
  expect(at()).toEqual([-600, -700, 1])
  fireEvent.wheel(el, { deltaX: 30, deltaY: -40 })
  expect(at()).toEqual([-630, -660, 1])
  expect(edges).not.toHaveBeenCalled()
  fireEvent.wheel(el, { deltaX: -5000, deltaY: 5000 })
  expect(at()).toEqual([400, -2700, 1])
  expect(edges.mock.calls.flat()).toEqual(['left', 'bottom'])
})

it('a pinch on the trackpad zooms around the pointer, within the limits', () => {
  const el = start()
  act(() => canvas.centerOnWorld(1000, 1000))
  fireEvent.wheel(el, { deltaY: -20, ctrlKey: true, clientX: 210, clientY: 120 })
  expect(at()).toEqual([-777.122, -877.122, 1.221])
  fireEvent.wheel(el, { deltaY: -900, ctrlKey: true, clientX: 210, clientY: 120 })
  expect(canvas.transform.scale).toBe(1.5)
  fireEvent.wheel(el, { deltaY: 900, ctrlKey: true, clientX: 210, clientY: 120 })
  expect(canvas.transform.scale).toBe(0.25)
})

it('a list that scrolls by itself keeps its wheel', () => {
  const el = start()
  const before = at()
  expect(fireEvent.wheel(el.querySelector('[data-canvas-own-scroll]')!, { deltaY: 50 })).toBe(true)
  expect(at()).toEqual(before)
})

it('the mouse drags it once it has moved four points, and not from a button', () => {
  const el = start()
  act(() => canvas.centerOnWorld(1000, 1000))
  pointer(el, 'pointerdown', 1, 100, 100)
  pointer(el, 'pointermove', 1, 102, 102)
  expect(at()).toEqual([-600, -700, 1])
  pointer(el, 'pointermove', 1, 150, 90)
  expect(at()).toEqual([-550, -710, 1])
  pointer(el, 'pointerup', 1, 150, 90)
  pointer(el, 'pointermove', 1, 300, 300)
  expect(at()).toEqual([-550, -710, 1])
  pointer(el.querySelector('button')!, 'pointerdown', 1, 100, 100)
  pointer(el, 'pointermove', 1, 200, 200)
  expect(at()).toEqual([-550, -710, 1])
})

it('two fingers move and zoom it, one does nothing', () => {
  const el = start()
  act(() => canvas.centerOnWorld(1000, 1000))
  pointer(el, 'pointerdown', 1, 110, 120, 'touch')
  pointer(el, 'pointermove', 1, 160, 120, 'touch')
  expect(at()).toEqual([-600, -700, 1])
  pointer(el, 'pointermove', 1, 110, 120, 'touch')
  pointer(el, 'pointerdown', 2, 210, 120, 'touch')
  pointer(el, 'pointermove', 2, 230, 140, 'touch')
  expect(at()).toEqual([-752.414, -863.242, 1.217])
  pointer(el, 'pointerup', 2, 230, 140, 'touch')
  pointer(el, 'pointermove', 1, 400, 400, 'touch')
  expect(at()).toEqual([-752.414, -863.242, 1.217])
})

it('the buttons zoom around the middle; a board that is all there is never leaves the screen', () => {
  start({ clampMinScaleToFit: true })
  act(() => canvas.centerOnWorld(1000, 1000))
  act(() => canvas.zoomBy(1.2))
  expect(at()).toEqual([-800, -900, 1.2])
  act(() => canvas.zoomBy(0.01))
  expect(at()).toEqual([0, 0, 0.25])
  expect(canvas.minScale).toBe(0.25)
})
