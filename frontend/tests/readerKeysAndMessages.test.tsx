// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { usePdfKeysBlock, type PdfKeyActionsBlock } from '@/components/lego_blocks/hooks/shared/usePdfKeysBlock'
import { captureSelectionBlock } from '@/components/lego_blocks/hooks/units/useTextSelectionBlock'
import { epubKeyTurnBlock } from '@/services/lego_blocks/units/epubReaderBlock'
import { readerProblemTextBlock } from '@/services/lego_blocks/units/readerProblemTextBlock'

globalThis.DOMRect ??= class { constructor(public x = 0, public y = 0, public width = 0, public height = 0) {} } as unknown as typeof DOMRect
afterEach(() => { cleanup(); document.body.innerHTML = '' })

const press = (key: string, init: KeyboardEventInit = {}, target: EventTarget = document.body) => {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
  target.dispatchEvent(event)
  return event.defaultPrevented
}
const actions = (hasMark = true) => ({
  zoomIn: vi.fn(), zoomOut: vi.fn(), actualSize: vi.fn(), fitPage: vi.fn(), firstPage: vi.fn(), lastPage: vi.fn(), screen: vi.fn(), undoMark: vi.fn(() => hasMark),
}) satisfies PdfKeyActionsBlock

describe('the PDF reader’s keys', () => {
  it('are heard only while the reader is on screen', () => {
    const act = actions()
    const { rerender } = renderHook(({ on }) => usePdfKeysBlock(on, act), { initialProps: { on: false } })
    expect(press('=', { metaKey: true })).toBe(false)
    expect(act.zoomIn).not.toHaveBeenCalled()
    rerender({ on: true })
    expect(press('=', { metaKey: true })).toBe(true)
    expect(act.zoomIn).toHaveBeenCalledOnce()
  })

  it('read on with Space, but let Space press a button and type in a field', () => {
    const act = actions()
    renderHook(() => usePdfKeysBlock(true, act))
    document.body.innerHTML = '<button></button><input>'
    press(' '); press(' ', { shiftKey: true })
    expect(act.screen.mock.calls).toEqual([[1], [-1]])
    press(' ', {}, document.querySelector('button')!); press(' ', {}, document.querySelector('input')!)
    expect(act.screen).toHaveBeenCalledTimes(2)
  })

  it('undo the last mark, and leave ⌘Z to others when there is none', () => {
    renderHook(() => usePdfKeysBlock(true, actions(false)))
    expect(press('z', { metaKey: true })).toBe(false)
  })
})

describe('the EPUB reader’s keys', () => {
  const key = (name: string, more = {}) => ({ key: name, shiftKey: false, metaKey: false, ctrlKey: false, altKey: false, ...more })
  it('turn pages with arrows, Page Up and Down, and Space', () => {
    expect(['ArrowRight', 'PageDown', ' ', 'ArrowLeft', 'PageUp', 'a'].map((name) => epubKeyTurnBlock(key(name), true, false))).toEqual([1, 1, 1, -1, -1, 0])
    expect(epubKeyTurnBlock(key(' ', { shiftKey: true }), true, false)).toBe(-1)
  })
  it('leave shortcuts, buttons and a scrolled book alone', () => {
    expect(epubKeyTurnBlock(key('ArrowLeft', { metaKey: true }), true, false)).toBe(0)
    expect(epubKeyTurnBlock(key(' '), true, true)).toBe(0)
    expect(epubKeyTurnBlock(key('PageDown'), false, false)).toBe(0)
  })
})

describe('a highlight across a page break', () => {
  it('gives each page its own words', () => {
    document.body.innerHTML = '<div id="a"><span>first half</span></div><div id="b"><span>second half</span></div>'
    Range.prototype.getClientRects = () => [new DOMRect(0, 0, 50, 10)] as unknown as DOMRectList
    const range = document.createRange()
    range.setStart(document.querySelector('#a span')!.firstChild!, 6)
    range.setEnd(document.querySelector('#b span')!.firstChild!, 6)
    expect(captureSelectionBlock(range).text).toBe('half second')
    expect(captureSelectionBlock(range, document.querySelector('#a')!).text).toBe('half')
    expect(captureSelectionBlock(range, document.querySelector('#b')!).text).toBe('second')
  })
})

describe('what a reader says about a file that does not open', () => {
  it('names what is wrong instead of the parser’s words', () => {
    expect(readerProblemTextBlock(new Error('Invalid PDF structure.'), 'pdf')).toMatch(/damaged or incomplete/)
    expect(readerProblemTextBlock(new Error('End of central directory not found'), 'epub')).toMatch(/This book could not be opened/)
    expect(readerProblemTextBlock(new Error('The PDF file is empty, i.e. its size is zero bytes.'), 'pdf')).toMatch(/empty/)
    expect(readerProblemTextBlock(new Error('File not found'), 'epub')).toMatch(/empty/)
    expect(readerProblemTextBlock(new DOMException('A requested file or directory could not be found', 'NotFoundError'), 'pdf')).toMatch(/not here any more/)
  })
  it('passes on a message already written for a person', () => {
    expect(readerProblemTextBlock(new Error('This PDF is protected, and none of the saved document passwords opens it.'), 'pdf')).toMatch(/none of the saved/)
  })
})
