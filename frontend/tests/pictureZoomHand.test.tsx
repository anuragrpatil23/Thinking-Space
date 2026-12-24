// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { usePictureZoomBlock, type PictureZoomBlock } from '@/components/lego_blocks/hooks/shared/usePictureZoomBlock'

// A picture under the hand: a 400 by 200 picture in a room of 200 by 200, so it opens at half its size.

let zoom: PictureZoomBlock
const swipe = vi.fn()
function Picture() {
  zoom = usePictureZoomBlock({ onSwipe: swipe })
  return <div ref={zoom.room} data-room><div ref={zoom.picture} data-picture /></div>
}
const hand = (type: string, values: object) => act(() => {
  const event = new Event(type, { bubbles: true, cancelable: true })
  for (const [name, value] of Object.entries({ pointerId: 1, pointerType: 'mouse', button: 0, clientX: 0, clientY: 0, ...values })) Object.defineProperty(event, name, { value })
  document.querySelector('[data-room]')!.dispatchEvent(event)
})
const drawn = () => document.querySelector<HTMLElement>('[data-picture]')!.style.transform
beforeEach(() => {
  swipe.mockReset()
  HTMLElement.prototype.setPointerCapture = () => {}
  vi.stubGlobal('ResizeObserver', class {
    seen: Element[] = []
    constructor(private tell: (entries: object[]) => void) {}
    observe(target: Element) {
      this.seen.push(target)
      if (this.seen.length === 2) act(() => this.tell(this.seen.map(one => ({ target: one, contentRect: one.hasAttribute('data-room') ? { width: 200, height: 200 } : { width: 400, height: 200 } }))))
    }
    disconnect() {}
  })
  render(<Picture />)
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('a pinch on the trackpad makes it larger where the pointer is, and a drag moves it inside its room', () => {
  expect([zoom.percent, zoom.canShrink]).toEqual([50, false])
  hand('wheel', { ctrlKey: true, metaKey: false, deltaX: 0, deltaY: -25, clientX: 100, clientY: 100 })
  expect([zoom.percent, zoom.canShrink]).toEqual([64, true])
  const before = drawn()
  hand('pointerdown', { clientX: 100, clientY: 100 })
  hand('pointermove', { clientX: 101, clientY: 100 })
  expect([drawn(), zoom.wasMoved()]).toEqual([before, false])
  hand('pointermove', { clientX: 900, clientY: 100 })
  hand('pointerup', { clientX: 900, clientY: 100 })
  expect(drawn()).toMatch(/^translate\(0px, /)
  expect(zoom.wasMoved()).toBe(true)
})

it('two fingers zoom it, two clicks in one place zoom it in and back', () => {
  hand('pointerdown', { pointerType: 'touch', clientX: 80, clientY: 100 })
  hand('pointerdown', { pointerType: 'touch', pointerId: 2, clientX: 120, clientY: 100 })
  hand('pointermove', { pointerType: 'touch', pointerId: 2, clientX: 160, clientY: 100 })
  expect(zoom.percent).toBe(100)
  hand('pointerup', { pointerType: 'touch', pointerId: 2 })
  hand('pointerup', { pointerType: 'touch' })
  act(() => zoom.fit())
  const click = () => { hand('pointerdown', { clientX: 50, clientY: 50 }); hand('pointerup', { clientX: 50, clientY: 50 }) }
  click(); click()
  expect(zoom.percent).toBeGreaterThan(50)
  click(); click()
  expect(zoom.percent).toBe(50)
})

it('a finger draws a fitted picture aside to the next one', () => {
  hand('pointerdown', { pointerType: 'touch', clientX: 150 })
  hand('pointermove', { pointerType: 'touch', clientX: 50 })
  hand('pointerup', { pointerType: 'touch', clientX: 50 })
  expect(swipe).toHaveBeenCalledWith(1)
})
