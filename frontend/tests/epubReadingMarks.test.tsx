// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReadingMarksSessionOrch } from '@/services/orchestrators/readingMarksOrch'
import { createMadeUpEpubView, createMadeUpMarkSession, letterAt, pencil } from './helpers/madeUpEpubView'

const store = vi.hoisted(() => ({ session: null as ReadingMarksSessionOrch | null, next: 0 }))
vi.mock('@/services/orchestrators/readingMarksOrch', async (original) => ({
  ...(await original<object>()),
  openReadingMarksOrch: (source: ReadingMarksSessionOrch['source']) => {
    store.session = createMadeUpMarkSession(source)
    return store.session
  },
  mintReadingMarkIdOrch: () => `mark-${store.next++}`,
}))

import { useEpubReadingMarksBlock } from '@/components/lego_blocks/hooks/shared/useEpubReadingMarksBlock'
import { epubInkOnPageBlock } from '@/components/lego_blocks/units/epubMarkDrawingBlock'
import { packReadingMarkStrokeBlock } from '@/services/lego_blocks/units/readingMarkBlock'
import type { ReadingMarkBlock } from '@/services/orchestrators/readingMarksOrch'
import { DEFAULT_PDF_MARK_STYLE_BLOCK, type PdfMarkStyleBlock } from '@/services/lego_blocks/units/pdfMarkStyleBlock'

const TEXT = ['The quick brown fox jumps over the lazy dog', 'A second paragraph with other words in it']
let penStyle: PdfMarkStyleBlock

function openBook(text = TEXT) {
  const book = createMadeUpEpubView([text])
  const { result } = renderHook(() => useEpubReadingMarksBlock({
    path: 'books/a.epub', enabled: true, getPlace: () => ({ fraction: 0.25, chapter: 'One' }), getPenStyle: () => penStyle,
  }))
  let unbind = () => {}
  let doc!: Document
  act(() => {
    unbind = result.current.bindView(book.view, book.overlayer)
    doc = book.load(0)
    result.current.openBook('urn:isbn:12345')
  })
  const draw = (...points: { x: number; y: number }[]) => act(() => {
    pencil(doc, 'pointerdown', points[0])
    for (const point of points.slice(1)) pencil(doc, 'pointermove', point)
    pencil(doc, 'pointerup', points[points.length - 1])
  })
  const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })
  const select = (from: number, to: number) => {
    const text = doc.querySelector('p')!.firstChild!
    act(() => {
      if (from === to) doc.getSelection()!.removeAllRanges()
      else doc.getSelection()!.setBaseAndExtent(text, from, text, to)
      doc.dispatchEvent(new Event('selectionchange'))
      vi.advanceTimersByTime(300)
    })
  }
  const tap = (point: { x: number; y: number }) => act(() => {
    doc.body.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: point.x, clientY: point.y }))
  })
  return { book, doc, result, draw, wait, select, tap, unbind: () => act(unbind), live: () => store.session!.getLive() }
}

/* A stroke in the margin right of paragraph 0, `down` px below its top. */
const margin = (down: number) => [{ x: 450, y: 100 + down }, { x: 455, y: 112 + down }, { x: 470, y: 104 + down }]

beforeEach(() => {
  store.next = 0
  penStyle = { ...DEFAULT_PDF_MARK_STYLE_BLOCK }
  vi.useFakeTimers({ now: 1_700_000_000_000, toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'Date', 'performance'] })
})
afterEach(() => { cleanup(); vi.useRealTimers(); document.body.innerHTML = ''; window.localStorage.clear() })

describe('the Pencil in a book', () => {
  it('stores ink beside its paragraph, with the paragraph’s words, and draws it', () => {
    const { live, draw, book } = openBook()
    draw(...margin(0))
    expect(live()).toHaveLength(1)
    expect(live()[0].mark).toMatchObject({ kind: 'ink', loc: { cfi: 'epubcfi(/6/2!/4/2)' }, quote: TEXT[0], where: 'One', pos: 0.25 })
    expect(book.overlay(0)).toContain('<path')
  })

  it('makes one mark of strokes near in time and place, and a new one after a pause', () => {
    const { live, draw, wait } = openBook()
    draw(...margin(0))
    wait(1000)
    draw(...margin(8))
    expect(live().map(({ mark }) => mark.strokes?.length)).toEqual([2])
    wait(1600)
    draw(...margin(8))
    expect(live().map(({ mark }) => mark.strokes?.length)).toEqual([2, 1])
  })

  it('rubs out one stroke at a time, and the next stroke begins a new mark', () => {
    const { live, draw } = openBook()
    draw(...margin(0))
    draw(...margin(40))
    penStyle = { ...penStyle, penTool: 'eraser' }
    draw(...margin(0).slice(0, 1))
    expect(live().map(({ mark }) => mark.strokes?.length)).toEqual([1])
    penStyle = { ...penStyle, penTool: 'pen' }
    draw(...margin(40))
    expect(live()).toHaveLength(2)
  })

  it('highlights whole words, and rubs a highlight out whole', () => {
    const { live, draw } = openBook()
    penStyle = { ...penStyle, penTool: 'highlighter' }
    draw(letterAt(0, 6), letterAt(0, 12))
    expect(live()[0].mark).toMatchObject({ kind: 'text', quote: 'quick brown', loc: { cfi: 'epubcfi(/6/2!/4/2,/1:4,/1:15)' } })
    penStyle = { ...penStyle, penTool: 'eraser' }
    draw(letterAt(0, 8))
    expect(live()).toHaveLength(0)
  })

  it('stores nothing when the stroke is called off, or after the view has gone', () => {
    const { live, draw, doc, unbind } = openBook()
    act(() => {
      pencil(doc, 'pointerdown', margin(0)[0])
      pencil(doc, 'pointermove', margin(0)[1])
      pencil(doc, 'pointercancel', margin(0)[1])
    })
    unbind()
    draw(...margin(0))
    expect(live()).toHaveLength(0)
  })
})

/* Until 26 Dec 2026 ink had an address that led to the whole page, and not to its paragraph. */
describe('ink from before it had its paragraph’s address', () => {
  const OLD = 'epubcfi(/6/2!,/4,/4)'
  const asOld = (book: ReturnType<typeof openBook>) => {
    const { id, mark } = book.live()[0]
    act(() => store.session!.put(id, { ...mark, loc: { ...mark.loc, cfi: OLD } }))
    return id
  }

  it('is drawn at the paragraph that has its words, and can be tapped and rubbed out there', () => {
    const opened = openBook()
    const { draw, tap, book, live, result } = opened
    const second = margin(100)
    draw(...second)
    const drawn = book.overlay(0)
    expect(drawn).toContain('<path')
    const id = asOld(opened)
    expect(book.overlay(0)).toBe(drawn)
    expect(live()[0].mark.loc.cfi).toBe(OLD)
    tap(second[1])
    expect(result.current.activeMark?.id).toBe(id)
    penStyle = { ...penStyle, penTool: 'eraser' }
    draw(second[1])
    expect(live()).toHaveLength(0)
  })

  it('is not drawn where two paragraphs have those words, and stays in the store', () => {
    const opened = openBook(['The same line', 'The same line'])
    opened.draw(...margin(0))
    asOld(opened)
    expect(opened.book.overlay(0)).not.toContain('<path')
    expect(opened.live()).toHaveLength(1)
  })
})

describe('ink on a page without a paragraph', () => {
  /* A picture alone, or a drawn cover: the page itself is what the ink is beside. */
  const drawOn = (bodyBox: DOMRect[]) => {
    const { doc, draw, live, book } = openBook()
    doc.body.innerHTML = '<img alt=""/><svg xmlns="http://www.w3.org/2000/svg"></svg>'
    doc.body.getClientRects = () => bodyBox as unknown as DOMRectList
    doc.documentElement.getClientRects = () => [new DOMRect(0, 0, 480, 600)] as unknown as DOMRectList
    draw(...margin(0))
    expect(live().map(({ mark }) => [mark.loc.cfi, mark.loc.block])).toEqual([['epubcfi(/6/2!/4)', '']])
    expect(book.overlay(0)).toContain('d="M450.0 100.0')
  }

  it('is stored and drawn', () => drawOn([new DOMRect(40, 0, 400, 404)]))
  it('is so too where the body has no box of its own (display: contents)', () => drawOn([]))
})

describe('ink after another text size', () => {
  /* 1000 wide, so that a stored unit is a pixel; the page is 600 high. */
  const at = (y: number) => ({ strokes: [packReadingMarkStrokeBlock([{ x: 0, y }, { x: 50, y: y + 20 }])] }) as ReadingMarkBlock
  const origin = { left: 0, top: 500, width: 1000 }
  const boxes = [new DOMRect(0, 500, 1000, 100), new DOMRect(1100, 0, 1000, 80)]

  it('stays where it is while that is on the page', () => {
    expect(epubInkOnPageBlock(at(40), origin, boxes, 600)).toEqual(origin)
  })
  it('goes on to the next page with its paragraph', () => {
    expect(epubInkOnPageBlock(at(150), origin, boxes, 600)).toEqual({ left: 1100, top: -100, width: 1000 })
  })
  it('is kept at the edge of the page where its paragraph goes no further', () => {
    expect(epubInkOnPageBlock(at(150), origin, boxes.slice(0, 1), 600).top).toBe(430)
    expect(epubInkOnPageBlock(at(-560), origin, boxes, 600).top).toBe(560)
  })
})

describe('selecting and tapping in a book', () => {
  it('highlights the selected words, takes the mark back, and says when there is nothing left to undo', () => {
    const { live, select, result } = openBook()
    select(4, 9)
    expect(result.current.selection).toMatchObject({ text: 'quick', cfi: 'epubcfi(/6/2!/4/2,/1:4,/1:9)' })
    /* In this window's coordinates: the frame starts at 200, 50. */
    expect(result.current.selection!.rect).toMatchObject({ left: 272, top: 150 })
    act(() => result.current.highlight('green'))
    expect(live()[0].mark).toMatchObject({ quote: 'quick', color: 'green' })
    expect(result.current.selection).toBeNull()
    act(() => { expect(result.current.undoLastMark()).toBe(true) })
    expect(live()).toHaveLength(0)
    expect(result.current.canUndo).toBe(false)
  })

  it('highlights a whole chapter, which is selected from element to element', () => {
    const { doc, result, wait, live, book } = openBook()
    act(() => { doc.getSelection()!.selectAllChildren(doc.body); doc.dispatchEvent(new Event('selectionchange')) })
    wait(300)
    act(() => result.current.highlight('green'))
    expect(live()[0].mark.loc.cfi).toBe(`epubcfi(/6/2!/4,/2/1:0,/4/1:${TEXT[1].length})`)
    expect(book.overlay(0)).toContain(`data-boxes="40,100`)
  })

  it('keeps the bar while a touch on it collapses the selection', () => {
    const { select, result, wait } = openBook()
    select(4, 9)
    act(() => result.current.holdSelection())
    select(0, 0)
    expect(result.current.selection).not.toBeNull()
    wait(1000)
    act(() => result.current.dismiss())
    expect(result.current.selection).toBeNull()
  })

  it('opens a note from the note itself, not from the paragraph it was written beside', () => {
    const { draw, tap, result } = openBook()
    draw(...margin(0))
    tap(letterAt(0, 10))
    expect(result.current.activeMark).toBeNull()
    tap(margin(0)[1])
    expect(result.current.activeEntry?.mark.kind).toBe('ink')
  })
})
