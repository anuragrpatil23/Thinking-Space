// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { readPageTopColorBlock } from '@/services/lego_blocks/units/pageTopColorBlock'

const RGBA: Record<string, number[]> = { 'rgb(255, 255, 255)': [255, 255, 255, 255], 'rgba(20, 24, 44, 0.26)': [20, 24, 44, 66] }

beforeEach(() => {
  // jsdom draws nothing: a brush that knows two colours
  let css = ''
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    clearRect: () => {}, fillRect: () => {}, set fillStyle(value: string) { css = value },
    getImageData: () => ({ data: RGBA[css] ?? [0, 0, 0, 0] }),
  } as unknown as null)
})
afterEach(() => { vi.restoreAllMocks(); document.body.innerHTML = '' })

/** What stands at the corner, the nearest first. */
const top = (...styles: string[]) => {
  document.elementsFromPoint = () => styles.map((style) => {
    const at = document.createElement('div')
    at.setAttribute('style', style)
    return document.body.appendChild(at)
  })
  return readPageTopColorBlock()
}

it('reads the paper under the clock, and says nothing for a veil over a page it cannot see', () => {
  const window = 'background-color:white'
  const veil = 'position:fixed;background-color:rgba(20, 24, 44, 0.26)'
  expect(top('', window)).toBe('#ffffff')
  // As in search: the panel's own layer, which has no colour, then the veil beside it
  expect(top('position:fixed', veil, window)).toBeUndefined()
})
