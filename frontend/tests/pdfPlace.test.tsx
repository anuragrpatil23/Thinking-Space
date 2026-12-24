// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { usePdfPlaceBlock } from '@/components/lego_blocks/hooks/shared/usePdfPlaceBlock'
import { useScrollHidesTitleBlock } from '@/components/lego_blocks/hooks/shared/useScrollHidesTitleBlock'
import { currentPdfPageBlock } from '@/services/lego_blocks/units/pdfCurrentPageBlock'

// A pane of 100 pages, each `pageHeight` tall, that scrolls as a browser's would.
const HEADER = 50
const VIEW = 800
let pageHeight = 1000
let pane: HTMLElement
let pages: Map<number, HTMLDivElement>
const box = (top: number, height: number) => ({ top, bottom: top + height, height, left: 0, right: 0, width: 0 }) as DOMRect

function scrollTo(top: number) {
  pane.scrollTop = top
  pane.dispatchEvent(new Event('scroll'))
  vi.advanceTimersByTime(20)
}

beforeEach(() => {
  vi.useFakeTimers()
  pageHeight = 1000
  pane = document.createElement('div')
  pane.style.scrollPaddingTop = `${HEADER}px`
  document.body.append(pane)
  pane.getBoundingClientRect = () => box(0, VIEW)
  Object.defineProperty(pane, 'clientHeight', { get: () => VIEW })
  Object.defineProperty(pane, 'scrollHeight', { get: () => HEADER + 100 * pageHeight })
  pane.scrollTo = ((options: ScrollToOptions) => { pane.scrollTop = options.top ?? 0; pane.dispatchEvent(new Event('scroll')) }) as typeof pane.scrollTo
  pages = new Map(Array.from({ length: 100 }, (_, i) => {
    const el = document.createElement('div')
    el.getBoundingClientRect = () => box(HEADER + i * pageHeight - pane.scrollTop, pageHeight)
    return [i + 1, el]
  }))
})
afterEach(() => { vi.useRealTimers(); document.body.innerHTML = '' })

function open() {
  const setPageNumber = vi.fn()
  const props = { path: 'a.pdf', numPages: 100, viewportRef: { current: pane }, pageRefs: { current: pages }, setPageNumber, viewportWidth: 1000, viewportHeight: VIEW, displayedScale: 1 }
  return { setPageNumber, props, ...renderHook((p: typeof props) => usePdfPlaceBlock(p), { initialProps: props }) }
}

describe('where the reader is in a PDF', () => {
  it('keeps the same words at the top when the window turns or changes width', () => {
    const { rerender, props } = open()
    act(() => scrollTo(49_300)) // page 50, 30% down
    pageHeight = 600
    rerender({ ...props, viewportWidth: 600, displayedScale: 0.6 })
    expect(pane.scrollTop).toBeCloseTo(49 * 600 + 0.3 * 600, 0)
  })

  it('knows the page when the place was put back before it could listen', () => {
    pane.scrollTop = 14_300
    expect(open().setPageNumber).toHaveBeenLastCalledWith(15)
  })

  it('is not moved by being hidden and shown again', () => {
    const { rerender, props } = open()
    act(() => scrollTo(49_300))
    rerender({ ...props, viewportWidth: 0, viewportHeight: 0 })
    rerender(props)
    expect(pane.scrollTop).toBe(49_300)
  })

  it('leaves a zoom alone: the point under the fingers is that gesture’s', () => {
    const { rerender, props } = open()
    act(() => scrollTo(49_300))
    pageHeight = 2000
    rerender({ ...props, displayedScale: 2 })
    expect(pane.scrollTop).toBe(49_300)
  })

  it('names the page asked for until it arrives, not the ones passed on the way', () => {
    const { result, setPageNumber } = open()
    act(() => result.current.travelTo(5000, 6))
    act(() => scrollTo(2000))
    expect(setPageNumber.mock.calls.map(([page]) => page)).toEqual([6])
    act(() => { scrollTo(5000); vi.advanceTimersByTime(300) })
    expect(setPageNumber).toHaveBeenLastCalledWith(6)
  })

  it('goes back to the same words after a jump, whatever the zoom is by then, one jump at a time', () => {
    const { result, rerender, props } = open()
    act(() => scrollTo(2500))
    act(() => { result.current.rememberPlace(); result.current.travelTo(39_000, 40) })
    act(() => { result.current.rememberPlace(); result.current.travelTo(79_000, 80) })
    pageHeight = 2000
    rerender({ ...props, displayedScale: 2 })
    expect(result.current.backPage).toBe(40)
    act(() => result.current.goBack())
    expect(result.current.backPage).toBe(3)
    act(() => result.current.goBack())
    expect(pane.scrollTop).toBe(2 * 2000 + 0.5 * 2000)
    expect(result.current.backPage).toBeNull()
  })
})

describe('the page being read', () => {
  const at = (scrollTop: number, height = 1000, atEnd = false) => currentPdfPageBlock({
    numPages: 100, viewTop: HEADER, viewBottom: VIEW, atEnd,
    pageRectFor: (page) => box(HEADER + (page - 1) * height - scrollTop, height),
  })
  it('is the page filling the window, not the strip of the one before it', () => {
    expect(at(0)).toBe(1)
    expect(at(700)).toBe(1)
    expect(at(950)).toBe(2)
  })
  it('is the page just gone to, even when several fit on the screen', () => {
    for (const height of [80, 200, 500, 3000]) expect(at(41 * height, height)).toBe(42)
  })
  it('is the last page at the end of the document', () => {
    expect(at(99_200, 1000, true)).toBe(100)
  })
})

describe('the name of a PDF', () => {
  it('stays when the reader opens at a remembered place, and leaves when a hand scrolls on', () => {
    const onChromeHiddenChange = vi.fn()
    renderHook(() => useScrollHidesTitleBlock({ viewportRef: { current: pane }, gestureActiveRef: { current: false }, ownScrollUntilRef: { current: 0 }, onChromeHiddenChange }))
    scrollTo(14_300)
    expect(onChromeHiddenChange).not.toHaveBeenCalled()
    pane.dispatchEvent(new Event('wheel', { bubbles: true }))
    scrollTo(14_400)
    expect(onChromeHiddenChange).toHaveBeenLastCalledWith(true)
  })
})
