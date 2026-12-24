// @vitest-environment jsdom
// The freeform canvas under a mouse, fingers, a trackpad and its own buttons. The arithmetic alone
// is freeformCanvasViewBlock; here is what a person's moves make of it, on made-up sizes.

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import FreeformCanvasBlock from '@/components/lego_blocks/units/ui/FreeformCanvasBlock'
import { centreOnBoardBlock } from '@/components/lego_blocks/units/ui/boardCentreBlock'
import { clampFreeformViewBlock, freeformDotsStyleBlock, freeformOpeningViewBlock, freeformWorldBlock, zoomFreeformViewBlock } from '@/services/lego_blocks/units/freeformCanvasViewBlock'

const size = { view: { w: 1000, h: 700 }, board: { w: 2000, h: 1000 } }
let measure: Array<() => void> = []
let clock = 0

const isBoard = (el: HTMLElement) => el.style.position === 'absolute' && el.style.width === 'max-content'
const sizeOf = (el: HTMLElement) => (isBoard(el) ? size.board : size.view)

beforeEach(() => {
  size.view = { w: 1000, h: 700 }
  size.board = { w: 2000, h: 1000 }
  measure = []
  clock = 0
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] })
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  vi.stubGlobal('ResizeObserver', class { constructor(run: () => void) { measure.push(run) } observe() {} disconnect() {} })
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { return sizeOf(this).w })
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) { return sizeOf(this).h })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return sizeOf(this).w })
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) { return sizeOf(this).h })
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const card = this.dataset.testid === 'card'
    const { w, h } = card ? { w: 100, h: 50 } : sizeOf(this)
    const at = card ? { x: 300, y: 400 } : { x: 10, y: 20 }
    return { left: at.x, top: at.y, width: w, height: h, right: at.x + w, bottom: at.y + h, x: at.x, y: at.y, toJSON: () => null }
  })
  HTMLElement.prototype.setPointerCapture = () => {}
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

function open(props: { inPanel?: boolean; fill?: boolean } = { fill: true }) {
  const pressed = vi.fn()
  const { container } = render(
    <FreeformCanvasBlock dots {...props}>
      <button data-testid="button" onClick={pressed}>A button</button>
      <div data-testid="card" onClick={pressed} style={{ backgroundColor: 'rgb(200, 220, 250)' }}>A card</div>
    </FreeformCanvasBlock>,
  )
  const canvas = container.firstElementChild as HTMLElement
  const board = [...container.querySelectorAll<HTMLElement>('div')].find(isBoard)!
  const world = board.parentElement!
  const at = () => {
    const [x, y, scale] = world.style.transform.match(/-?[\d.]+(?:e-?\d+)?/g)!.map(Number)
    return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, scale: Math.round(scale * 1000) / 1000 }
  }
  const rest = (ms = 1000) => act(() => { vi.advanceTimersByTime(ms) })
  /** A pointer event at a time of its own: jsdom has no PointerEvent, and the speed of a flick is read from the times. */
  const pointer = (type: string, on: Element, id: number, x: number, y: number, kind = 'touch', after = 10) => {
    clock += after
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y })
    Object.defineProperties(event, { pointerId: { value: id }, pointerType: { value: kind }, timeStamp: { value: clock } })
    act(() => { on.dispatchEvent(event) })
  }
  const resize = () => act(() => { for (const run of measure) run() })
  return { canvas, board, world, at, rest, pointer, resize, pressed, card: screen.getByTestId('card'), button: screen.getByTestId('button') }
}

describe('the freeform canvas', () => {
  it('opens at full size a little in from the edge, with a map of the whole board', () => {
    const { at, canvas } = open()
    // The board is wider than tall: it stands 500 down in its square of 2000.
    expect(at()).toEqual({ x: 32, y: -492, scale: 1 })
    expect(canvas.querySelector('[title^="The whole board"]')).not.toBeNull()
  })

  it('is dragged with the mouse from the sheet or a card, never from a button, and drops the click of the lift', () => {
    const { at, canvas, card, button, pointer, rest, pressed } = open()
    pointer('pointerdown', button, 1, 100, 100, 'mouse')
    pointer('pointermove', canvas, 1, 200, 200, 'mouse')
    pointer('pointerup', canvas, 1, 200, 200, 'mouse')
    rest()
    expect(at()).toEqual({ x: 32, y: -492, scale: 1 })
    pointer('pointerdown', card, 1, 100, 100, 'mouse')
    pointer('pointermove', canvas, 1, 102, 101, 'mouse')
    pointer('pointermove', canvas, 1, 40, 60, 'mouse')
    pointer('pointerup', canvas, 1, 40, 60, 'mouse')
    fireEvent.click(card)
    expect(pressed).not.toHaveBeenCalled()
    rest()
    expect(at()).toEqual({ x: -28, y: -532, scale: 1 })
    fireEvent.click(card)
    expect(pressed).toHaveBeenCalledOnce()
  })

  it('keeps some of the board in sight', () => {
    const { at, canvas, rest } = open()
    fireEvent.wheel(canvas, { deltaX: 9000, deltaY: 9000 })
    rest()
    expect(at()).toEqual({ x: -1160, y: -1460, scale: 1 })
    fireEvent.wheel(canvas, { deltaX: -9000, deltaY: -9000 })
    rest()
    expect(at()).toEqual({ x: 160, y: 160, scale: 1 })
  })

  it('is a picture while it moves, and sharp again once it rests', () => {
    const { canvas, world, board, rest } = open()
    fireEvent.wheel(canvas, { deltaX: 5, deltaY: 5 })
    expect([world.style.willChange, board.style.pointerEvents]).toEqual(['transform', 'none'])
    rest(200)
    expect([world.style.willChange, board.style.pointerEvents]).toEqual(['', ''])
  })

  it('goes on after a flick of the finger and comes to rest, but not after the finger rested', () => {
    const { at, canvas, pointer, rest } = open()
    const swipe = (wait: number) => {
      pointer('pointerdown', canvas, 1, 500, 500)
      for (const x of [480, 460, 440, 420]) pointer('pointermove', canvas, 1, x, 500)
      pointer('pointerup', canvas, 1, 420, 500, 'touch', wait)
    }
    swipe(200)
    rest(3000)
    expect(at().x).toBe(-48)
    swipe(10)
    rest(3000)
    const gone = at().x
    expect(gone).toBeLessThan(-300)
    rest(3000)
    expect(at().x).toBe(gone)
  })

  it('is pinched around the point between two fingers, and the finger that stays goes on moving it', () => {
    const { at, canvas, pointer, rest } = open()
    pointer('pointerdown', canvas, 1, 410, 320)
    pointer('pointerdown', canvas, 2, 610, 320)
    pointer('pointermove', canvas, 2, 510, 320)
    rest()
    expect(at()).toEqual({ x: 160, y: -96, scale: 0.5 })
    pointer('pointerup', canvas, 2, 510, 320)
    pointer('pointermove', canvas, 1, 400, 330)
    rest()
    expect(at()).toEqual({ x: 150, y: -86, scale: 0.5 })
  })

  it('zooms around the pointer, and the button puts it back where it opened', () => {
    const { at, canvas, rest } = open()
    fireEvent.wheel(canvas, { deltaY: 50, ctrlKey: true, clientX: 510, clientY: 370 })
    rest()
    expect(at().scale).toBe(0.607)
    fireEvent.click(screen.getByTitle('Back to full size'))
    rest()
    expect(at()).toEqual({ x: 32, y: -492, scale: 1 })
  })

  it('stays put on screen when the board grows, and follows the width of a side panel until it is moved', () => {
    const page = open()
    size.board = { w: 2400, h: 1000 }
    page.resize()
    // The square grew by 400, so the board stands 200 further down in it, and the view 200 up.
    expect(page.at()).toEqual({ x: 32, y: -692, scale: 1 })
    cleanup()
    size.board = { w: 1200, h: 400 }
    const panel = open({ inPanel: true })
    expect(panel.at().scale).toBe(0.793)
    size.view = { w: 1100, h: 700 }
    panel.resize()
    expect(panel.at().scale).toBe(0.877)
    fireEvent.wheel(panel.canvas, { deltaX: 10, deltaY: 0 })
    panel.rest()
    size.view = { w: 1000, h: 700 }
    panel.resize()
    expect(panel.at().scale).toBe(0.877)
  })

  it('brings a box to the middle when asked', () => {
    const { at, card } = open()
    act(() => { centreOnBoardBlock(card) })
    // The view's middle is at 510, 370; the card's at 350, 425.
    expect(at()).toEqual({ x: 160, y: -547, scale: 1 })
  })
})

describe('where a board stands', () => {
  it('zooms between a twentieth and twice its size', () => {
    const start = { x: 0, y: 0, scale: 1 }
    expect(zoomFreeformViewBlock(start, 100, 10, 10)).toEqual({ x: -10, y: -10, scale: 2 })
    expect(zoomFreeformViewBlock(start, 0.0001, 0, 0).scale).toBe(0.05)
  })
  it('is centred when it is narrower than the page', () => {
    const content = { w: 400, h: 300 }
    const world = freeformWorldBlock(content)
    expect(world).toEqual({ side: 400, ox: 0, oy: 50 })
    expect(freeformOpeningViewBlock({ world, view: { w: 1000, h: 900 }, content, fill: true, inPanel: false })).toEqual({ x: 300, y: -42, scale: 1 })
    expect(clampFreeformViewBlock({ x: 900, y: 900, scale: 1 }, world, { w: 1000, h: 900 })).toEqual({ x: 160, y: 160, scale: 1 })
  })
  it('keeps its dots apart however far out it is seen', () => {
    expect(freeformDotsStyleBlock({ x: 3, y: 4, scale: 1 })).toMatchObject({ backgroundSize: '26px 26px', backgroundPosition: '3px 4px' })
    expect(parseFloat(freeformDotsStyleBlock({ x: 0, y: 0, scale: 0.05 }).backgroundSize)).toBeGreaterThan(4.5)
  })
})
