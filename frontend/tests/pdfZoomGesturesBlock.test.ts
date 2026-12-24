// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { listenForPdfZoomBlock, type PdfZoomTargetBlock } from '@/components/lego_blocks/units/pdfZoomGesturesBlock'

// Which touches and wheel events zoom a PDF, and which are left to scroll.
let pane: HTMLElement
let stop: () => void
let shown: number
let zooming: boolean
let zoom: { [K in keyof PdfZoomTargetBlock]: ReturnType<typeof vi.fn> & PdfZoomTargetBlock[K] }
let onPlainWheel: ReturnType<typeof vi.fn>

beforeEach(() => {
  pane = document.createElement('div')
  shown = 1
  zooming = false
  zoom = {
    laidOutScale: vi.fn(() => 1),
    shownScale: vi.fn(() => shown),
    isZooming: vi.fn(() => zooming),
    begin: vi.fn(() => { zooming = true }),
    holdScale: vi.fn(),
    preview: vi.fn((scale: number) => { const changed = scale !== shown; shown = scale; return changed }),
    commitAfter: vi.fn(),
    cancelCommit: vi.fn(),
    commitWaiting: vi.fn(),
  } as unknown as typeof zoom
  onPlainWheel = vi.fn()
  stop = listenForPdfZoomBlock(pane, zoom, onPlainWheel as unknown as (event: WheelEvent) => void)
})
afterEach(() => stop())

type Finger = [x: number, y: number, touchType?: string]
function touch(type: string, ...fingers: Finger[]): Event {
  const event = new Event(type, { cancelable: true })
  Object.defineProperty(event, 'touches', { value: fingers.map(([clientX, clientY, touchType]) => ({ clientX, clientY, touchType })) })
  pane.dispatchEvent(event)
  return event
}
function wheel(deltaY: number, ctrlKey = true): WheelEvent {
  const event = new WheelEvent('wheel', { deltaY, ctrlKey, clientX: 40, clientY: 50, cancelable: true })
  pane.dispatchEvent(event)
  return event
}

it('zooms about the fingers once they have spread, and commits when they lift', () => {
  touch('touchstart', [100, 100], [200, 100])
  expect(touch('touchmove', [95, 100], [205, 100]).defaultPrevented).toBe(false)
  expect(zoom.begin).not.toHaveBeenCalled()
  expect(touch('touchmove', [50, 100], [250, 100]).defaultPrevented).toBe(true)
  expect(zoom.begin).toHaveBeenCalledWith(150, 100)
  expect(zoom.holdScale).toHaveBeenCalledWith(1)
  expect(zoom.preview).toHaveBeenLastCalledWith(2)
  touch('touchend')
  expect(zoom.commitAfter).toHaveBeenCalledWith(0)
})

it('leaves two fingers that travel together to scroll, until they lift', () => {
  touch('touchstart', [100, 100], [200, 100])
  touch('touchmove', [95, 160], [205, 160])
  touch('touchmove', [20, 160], [280, 160])
  touch('touchend')
  expect(zoom.begin).not.toHaveBeenCalled()
  expect(zoom.commitAfter).not.toHaveBeenCalled()
})

it('never zooms or scrolls for the Pencil, even with a palm down', () => {
  expect(touch('touchstart', [100, 100, 'stylus'], [200, 100]).defaultPrevented).toBe(true)
  touch('touchmove', [20, 100, 'stylus'], [280, 100])
  expect(zoom.begin).not.toHaveBeenCalled()
})

it('waits for a trackpad pinch to mean it, then loses none of its travel', () => {
  expect(wheel(-3).defaultPrevented).toBe(true)
  wheel(-3)
  expect(zoom.begin).not.toHaveBeenCalled()
  wheel(-4)
  expect(zoom.begin).toHaveBeenCalledWith(40, 50)
  expect(zoom.preview).toHaveBeenLastCalledWith(Number(Math.exp(0.1).toFixed(2)))
  expect(zoom.commitAfter).toHaveBeenCalledWith(200)
})

it('stays between the smallest and the largest scale', () => {
  wheel(-1000)
  expect(zoom.preview).toHaveBeenLastCalledWith(5)
  wheel(1000)
  expect(zoom.preview).toHaveBeenLastCalledWith(0.4)
})

it('ends a waiting pinch before it passes a scroll on', () => {
  wheel(20, false)
  expect(zoom.commitWaiting.mock.invocationCallOrder[0]).toBeLessThan(onPlainWheel.mock.invocationCallOrder[0])
  expect(zoom.begin).not.toHaveBeenCalled()
})
