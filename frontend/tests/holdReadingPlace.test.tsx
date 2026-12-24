// @vitest-environment jsdom
// A page whose lines break anew (a window made narrow, a phone turned, larger text) stays at what was read.
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useHoldReadingPlaceBlock } from '@/components/lego_blocks/hooks/shared/useHoldReadingPlaceBlock'
import { setTextGrowthBlock, textGrowthBlock } from '@/services/lego_blocks/units/systemTextSizeBlock'

let lineHeight = 20
let scroller: HTMLElement
const box = (top: number, height: number) => ({ top, height, bottom: top + height, left: 0, right: 400, width: 400, x: 0, y: top }) as DOMRect
/** The line at the height where a person reads: 30 % down the box. */
const read = () => Math.floor((scroller.scrollTop + 240) / lineHeight)

beforeEach(() => {
  vi.useFakeTimers()
  lineHeight = 20
  document.body.innerHTML = `<div id="s">${Array.from({ length: 200 }, (_, at) => `<p data-at="${at}"></p>`).join('')}</div>`
  scroller = document.getElementById('s') as HTMLElement
  scroller.getBoundingClientRect = () => box(0, 800)
  const lines = [...scroller.children] as HTMLElement[]
  lines.forEach((line, at) => { line.getBoundingClientRect = () => box(at * lineHeight - scroller.scrollTop, lineHeight) })
  document.elementsFromPoint = (_x, y) => [lines[Math.floor((scroller.scrollTop + y) / lineHeight)], scroller]
  renderHook(() => useHoldReadingPlaceBlock(true))
})
afterEach(() => { cleanup(); vi.useRealTimers(); window.innerWidth = 1024 })

const scrollTo = (top: number) => {
  scroller.scrollTop = top
  scroller.dispatchEvent(new Event('scroll'))
  vi.advanceTimersByTime(200)
}

it('larger text', () => {
  scrollTo(2000)
  const before = read()
  lineHeight = 33
  setTextGrowthBlock(textGrowthBlock(28))
  vi.advanceTimersByTime(700)
  expect(read()).toBe(before)
})

it('another width, and back; the keyboard moves nothing', () => {
  scrollTo(2000)
  const before = read()
  window.dispatchEvent(new Event('resize'))
  vi.advanceTimersByTime(700)
  expect(scroller.scrollTop).toBe(2000)
  for (const [width, high] of [[500, 50], [1024, 20]]) {
    window.innerWidth = width
    lineHeight = high
    window.dispatchEvent(new Event('resize'))
    vi.advanceTimersByTime(700)
    expect(read()).toBe(before)
  }
  expect(scroller.scrollTop).toBeCloseTo(2000, 0)
})

it('a finger on the page has the last word', () => {
  scrollTo(2000)
  window.innerWidth = 500
  window.dispatchEvent(new Event('resize'))
  window.dispatchEvent(new Event('touchstart'))
  lineHeight = 50
  vi.advanceTimersByTime(700)
  expect(scroller.scrollTop).toBe(2000)
})

it('an editor, which keeps its own place, is left alone', () => {
  scroller.className = 'cm-editor'
  scrollTo(2000)
  lineHeight = 33
  setTextGrowthBlock(textGrowthBlock(28))
  vi.advanceTimersByTime(700)
  expect(scroller.scrollTop).toBe(2000)
})
