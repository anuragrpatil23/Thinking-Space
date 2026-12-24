import { describe, expect, it } from 'vitest'
import {
  erasePdfMarksAtBlock,
  hitTestPdfMarksBlock,
  parsePdfDateBlock,
  pdfAnnotationToReadingMarkBlock,
  pdfInkMarkBlock,
  pdfQuoteUnderQuadsBlock,
  pdfTextMarkBlock,
  readingMarkColorFromRgbBlock,
  readingMarkToPdfDraftBlock,
  resolveReadingMarkRgbBlock,
} from '@/services/lego_blocks/units/pdfReadingMarkBlock'

// One line of text at baseline y=700, 100 units wide: 20 characters, 5 units each.
const run = { str: 'alpha beta gamma end', transform: [1, 0, 0, 1, 100, 700], width: 100, height: 10 }
// TL, TR, BL, BR
const quad = (left: number, right: number, top = 711, bottom = 698) =>
  [left, top, right, top, left, bottom, right, bottom]

describe('pdfReadingMarkBlock', () => {
  it('reads the words under a quad, widened to whole words', () => {
    expect(pdfQuoteUnderQuadsBlock(quad(100, 200), [run])).toBe('alpha beta gamma end')
    // Covers "beta" (chars 6-10) only roughly: starts mid-word, ends mid-word.
    expect(pdfQuoteUnderQuadsBlock(quad(137, 148), [run])).toBe('beta')
  })

  it('ignores text on other lines', () => {
    expect(pdfQuoteUnderQuadsBlock(quad(100, 200, 650, 640), [run])).toBe('')
  })

  it('imports a highlight with a deterministic id and the annotation’s own date', () => {
    const annotation = {
      id: '12R', subtype: 'Highlight', quadPoints: new Float32Array(quad(100, 200)),
      color: new Uint8ClampedArray([250, 204, 21]), modificationDate: "D:20250102030405Z",
      contentsObj: { str: ' my note ' },
    }
    const params = { sourceId: 'pdf-abc', page: 2, annotation, runs: [run], pageHeight: 800, numPages: 10 }
    const first = pdfAnnotationToReadingMarkBlock(params)
    const second = pdfAnnotationToReadingMarkBlock(params)
    expect(first?.id).toBe(second?.id)
    expect(first?.id).toMatch(/^imp-/)
    expect(first?.mark).toMatchObject({
      kind: 'text', style: 'highlight', quote: 'alpha beta gamma end', color: 'yellow',
      note: 'my note', origin: 'pdf-import', del: 0, upd: Date.UTC(2025, 0, 2, 3, 4, 5),
    })
    expect(first?.mark.loc.page).toBe(2)
  })

  it('an undated import is older than anything the reader does', () => {
    const imported = pdfAnnotationToReadingMarkBlock({
      sourceId: 'pdf-abc', page: 1, runs: [], pageHeight: 800, numPages: 1,
      annotation: { id: '1R', subtype: 'Ink', inkLists: [new Float32Array([1, 2, 30, 40])] },
    })
    expect(imported?.mark.kind).toBe('ink')
    expect(imported?.mark.upd).toBe(1)
  })

  it('does not import what is not a mark', () => {
    expect(pdfAnnotationToReadingMarkBlock({
      sourceId: 'pdf-abc', page: 1, runs: [], pageHeight: 800, numPages: 1,
      annotation: { id: '1R', subtype: 'Link' },
    })).toBeNull()
  })

  it('keeps a foreign colour and recognises one of ours', () => {
    expect(readingMarkColorFromRgbBlock([250, 204, 21])).toBe('yellow')
    expect(readingMarkColorFromRgbBlock([1, 2, 3])).toBe('#010203')
    expect(resolveReadingMarkRgbBlock('#010203')).toEqual([1, 2, 3])
    expect(resolveReadingMarkRgbBlock('green')).toEqual([34, 197, 94])
  })

  it('reads PDF dates', () => {
    expect(parsePdfDateBlock("D:20260830101500+02'00'")).toBe(Date.UTC(2026, 7, 30, 8, 15, 0))
    expect(parsePdfDateBlock("D:20260830101500-05'30'")).toBe(Date.UTC(2026, 7, 30, 15, 45, 0))
    expect(parsePdfDateBlock('D:20260830101500Z')).toBe(Date.UTC(2026, 7, 30, 10, 15, 0))
    expect(parsePdfDateBlock('D:20260830101500')).toBe(Date.UTC(2026, 7, 30, 10, 15, 0))
    expect(parsePdfDateBlock('yesterday')).toBeNull()
    expect(parsePdfDateBlock(null)).toBeNull()
  })

  it('draws a mark and finds it again under a tap', () => {
    const text = pdfTextMarkBlock({ page: 1, quads: quad(100, 200), quote: 'q', color: 'yellow', pageHeight: 800, numPages: 4 })
    const inside = pdfTextMarkBlock({ page: 1, quads: quad(120, 140), quote: 'q', color: 'green', pageHeight: 800, numPages: 4 })
    const ink = pdfInkMarkBlock({
      page: 1, strokes: [[{ x: 300, y: 300 }, { x: 340, y: 340 }]], quote: '', color: 'red', width: 1.6, pageHeight: 800, numPages: 4,
    })
    const drafts = [
      readingMarkToPdfDraftBlock('wide', text)!,
      readingMarkToPdfDraftBlock('narrow', inside)!,
      readingMarkToPdfDraftBlock('ink', ink)!,
    ]
    expect(hitTestPdfMarksBlock(drafts, 1, { x: 180, y: 705 }, 4)).toBe('wide')
    // Where two overlap, the smaller one stays reachable.
    expect(hitTestPdfMarksBlock(drafts, 1, { x: 130, y: 705 }, 4)).toBe('narrow')
    expect(hitTestPdfMarksBlock(drafts, 1, { x: 321, y: 319 }, 4)).toBe('ink')
    expect(hitTestPdfMarksBlock(drafts, 1, { x: 500, y: 100 }, 4)).toBeNull()
    expect(hitTestPdfMarksBlock(drafts, 2, { x: 180, y: 705 }, 4)).toBeNull()
  })

  it('erases ink a stroke at a time and a highlight whole', () => {
    const word = pdfInkMarkBlock({
      page: 1, color: 'red', width: 1.6, quote: '', pageHeight: 800, numPages: 4,
      strokes: [
        [{ x: 300, y: 300 }, { x: 310, y: 310 }],
        [{ x: 330, y: 300 }, { x: 340, y: 310 }],
      ],
    })
    const dot = pdfInkMarkBlock({
      page: 1, color: 'red', width: 1.6, quote: '', pageHeight: 800, numPages: 4,
      strokes: [[{ x: 500, y: 500 }, { x: 502, y: 502 }]],
    })
    const band = pdfTextMarkBlock({ page: 1, quads: quad(100, 200), quote: 'q', color: 'yellow', pageHeight: 800, numPages: 4 })
    const live = [{ id: 'word', mark: word }, { id: 'dot', mark: dot }, { id: 'band', mark: band }]

    // Over the first letter only: the word keeps its second stroke.
    expect(erasePdfMarksAtBlock(live, 1, [{ x: 305, y: 305 }], 2)).toEqual([{ id: 'word', strokes: [word.strokes![1]] }])
    // The only stroke of a mark: the mark goes.
    expect(erasePdfMarksAtBlock(live, 1, [{ x: 501, y: 501 }], 2)).toEqual([{ id: 'dot' }])
    // A highlight goes whole.
    expect(erasePdfMarksAtBlock(live, 1, [{ x: 150, y: 705 }], 2)).toEqual([{ id: 'band' }])
    // Nothing nearby, or another page: nothing.
    expect(erasePdfMarksAtBlock(live, 1, [{ x: 600, y: 100 }], 2)).toEqual([])
    expect(erasePdfMarksAtBlock(live, 2, [{ x: 305, y: 305 }], 2)).toEqual([])
  })

  it('places a mark by how far through the document it is', () => {
    const top = pdfTextMarkBlock({ page: 1, quads: quad(100, 200, 800, 790), quote: '', color: 'yellow', pageHeight: 800, numPages: 4 })
    const later = pdfTextMarkBlock({ page: 3, quads: quad(100, 200, 400, 390), quote: '', color: 'yellow', pageHeight: 800, numPages: 4 })
    expect(top.pos).toBe(0)
    expect(later.pos).toBe(0.625)
  })

  it('does not draw a mark that has no PDF location', () => {
    expect(readingMarkToPdfDraftBlock('x', {
      kind: 'text', at: 1, upd: 1, quote: 'q', loc: { cfi: 'epubcfi(/6/2)' }, color: 'yellow', del: 0,
    })).toBeNull()
  })
})
