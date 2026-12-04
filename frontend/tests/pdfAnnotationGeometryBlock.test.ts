import { describe, expect, it } from 'vitest'
import {
  boundingRectBlock,
  mergeSelectionRectsBlock,
  PDF_ANNOTATION_EDITOR_TYPE_BLOCK,
  pdfPointToScreenBlock,
  screenPointToPdfBlock,
  screenRectToQuadPointsBlock,
  simplifyStrokeBlock,
  strokeToSvgPathBlock,
  toPdfStorageEntryBlock,
  type PdfPageGeometryBlock,
} from '@/services/lego_blocks/units/pdfAnnotationGeometryBlock'

const UNCROPPED: PdfPageGeometryBlock = {
  naturalWidth: 612,
  naturalHeight: 792,
  scale: 2,
  crop: { left: 0, top: 0, right: 0, bottom: 0 },
}

const CROPPED: PdfPageGeometryBlock = {
  ...UNCROPPED,
  crop: { left: 90, top: 70, right: 90, bottom: 70 },
}

describe('screen <-> pdf coordinates', () => {
  it('flips the y axis and divides out the zoom', () => {
    // Top-left of an uncropped page is the top-left in PDF space: (0, height).
    expect(screenPointToPdfBlock({ x: 0, y: 0 }, UNCROPPED)).toEqual({ x: 0, y: 792 })
    expect(screenPointToPdfBlock({ x: 200, y: 400 }, UNCROPPED)).toEqual({ x: 100, y: 592 })
  })

  it('offsets by the crop, so a mark lands in full-page coordinates', () => {
    expect(screenPointToPdfBlock({ x: 0, y: 0 }, CROPPED)).toEqual({ x: 90, y: 722 })
  })

  it('round-trips through screen space', () => {
    for (const geometry of [UNCROPPED, CROPPED]) {
      const original = { x: 137, y: 249 }
      const roundTripped = pdfPointToScreenBlock(screenPointToPdfBlock(original, geometry), geometry)
      expect(roundTripped.x).toBeCloseTo(original.x, 6)
      expect(roundTripped.y).toBeCloseTo(original.y, 6)
    }
  })

  it('keeps a mark in the same PDF place whether or not the crop is on', () => {
    /* The same printed word sits at different screen offsets under a crop, and
       the annotation must not move when the reader toggles trimming. */
    const uncroppedPoint = screenPointToPdfBlock({ x: 180, y: 140 }, UNCROPPED)
    const croppedPoint = screenPointToPdfBlock(
      { x: 180 - CROPPED.crop.left * UNCROPPED.scale, y: 140 - CROPPED.crop.top * UNCROPPED.scale },
      CROPPED,
    )
    expect(croppedPoint.x).toBeCloseTo(uncroppedPoint.x, 6)
    expect(croppedPoint.y).toBeCloseTo(uncroppedPoint.y, 6)
  })
})

describe('screenRectToQuadPointsBlock', () => {
  it('emits eight numbers in PDF QuadPoints order (TL, TR, BL, BR)', () => {
    const quad = screenRectToQuadPointsBlock({ left: 0, top: 0, width: 100, height: 20 }, UNCROPPED)
    expect(quad).toHaveLength(8)

    const [tlx, tly, trx, try_, blx, bly, brx, bry] = quad
    expect(tlx).toBe(0)
    expect(trx).toBe(50)
    expect(tly).toBe(792)
    expect(try_).toBe(792)
    // Bottom edge is lower in PDF space, i.e. a smaller y.
    expect(bly).toBeLessThan(tly)
    expect(bry).toBe(bly)
    expect(blx).toBe(tlx)
    expect(brx).toBe(trx)
  })
})

describe('boundingRectBlock', () => {
  it('returns PDF rect order [xMin, yMin, xMax, yMax]', () => {
    expect(boundingRectBlock([{ x: 5, y: 9 }, { x: 1, y: 20 }, { x: 8, y: 2 }]))
      .toEqual([1, 2, 8, 20])
  })

  it('degrades to a zero rect rather than Infinity on empty input', () => {
    expect(boundingRectBlock([])).toEqual([0, 0, 0, 0])
  })
})

describe('toPdfStorageEntryBlock', () => {
  it('produces the shape pdf.js dispatches on for a highlight', () => {
    const entry = toPdfStorageEntryBlock({
      kind: 'highlight',
      id: 'hl-1',
      pageNumber: 3,
      quadPoints: [10, 100, 60, 100, 10, 80, 60, 80],
      color: [250, 204, 21],
      opacity: 0.4,
      text: 'a passage',
    })

    expect(entry.annotationType).toBe(PDF_ANNOTATION_EDITOR_TYPE_BLOCK.HIGHLIGHT)
    expect(entry.pageIndex).toBe(2)
    expect(entry.quadPoints).toHaveLength(8)
    expect(entry.rect).toEqual([10, 80, 60, 100])

    /* `outlines` is mandatory even alongside quadPoints:
       `createNewAppearanceStream` iterates it, and omitting it throws
       "outlines is not iterable" out of saveDocument() — which silently broke
       every save. Wound TL -> TR -> BR -> BL, not QuadPoints order, or the
       filled path is a bow-tie. */
    const outlines = entry.outlines as number[][]
    expect(outlines).toHaveLength(1)
    expect(outlines[0]).toEqual([10, 100, 60, 100, 60, 80, 10, 80])
  })

  it('pads an ink rect by half the stroke width so the drawn shape is not clipped', () => {
    const entry = toPdfStorageEntryBlock({
      kind: 'ink',
      id: 'ink-1',
      pageNumber: 1,
      inkList: [[10, 10, 30, 40]],
      color: [220, 38, 38],
      opacity: 1,
      thickness: 4,
    })

    expect(entry.annotationType).toBe(PDF_ANNOTATION_EDITOR_TYPE_BLOCK.INK)
    expect(entry.rect).toEqual([8, 8, 32, 42])

    /* `paths.lines` is what the appearance stream is drawn from; `points` only
       feeds /InkList. Omitting `lines` produced an ink annotation with nothing
       visible in it. */
    const paths = entry.paths as { points: number[][]; lines: number[][] }
    expect(paths.points).toEqual([[10, 10, 30, 40]])
    expect(paths.lines).toHaveLength(1)
    // First tuple is the moveto, read from slots 4 and 5.
    expect(paths.lines[0].slice(4, 6)).toEqual([10, 10])
    expect(paths.lines[0].length % 6).toBe(0)
  })
})

describe('strokeToSvgPathBlock', () => {
  it('emits cubics rather than straight segments, so ink does not look spiky', () => {
    const path = strokeToSvgPathBlock([
      { x: 0, y: 0 }, { x: 10, y: 5 }, { x: 20, y: 0 }, { x: 30, y: 5 },
    ])
    expect(path.startsWith('M0.00 0.00')).toBe(true)
    expect(path).toContain('C')
    expect(path).not.toContain('L')
  })

  it('degrades safely on short input', () => {
    expect(strokeToSvgPathBlock([])).toBe('')
    expect(strokeToSvgPathBlock([{ x: 1, y: 2 }])).toBe('M1.00 2.00')
  })
})

describe('simplifyStrokeBlock', () => {
  it('never moves a gentle curve by more than the tolerance', () => {
    // A quarter circle sampled densely: every point is nearly in line with its
    // neighbours, which is the case that used to collapse into a single chord.
    const arc = Array.from({ length: 200 }, (_, index) => {
      const angle = (index / 199) * (Math.PI / 2)
      return { x: 10 * Math.cos(angle), y: 10 * Math.sin(angle) }
    })
    const tolerance = 0.05
    const simplified = simplifyStrokeBlock(arc, tolerance)
    expect(simplified.length).toBeGreaterThan(4)
    expect(simplified.length).toBeLessThan(60)
    for (const point of arc) {
      let nearest = Infinity
      for (let index = 0; index + 1 < simplified.length; index += 1) {
        const a = simplified[index]
        const b = simplified[index + 1]
        const dx = b.x - a.x
        const dy = b.y - a.y
        const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy)))
        nearest = Math.min(nearest, Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy)))
      }
      expect(nearest).toBeLessThanOrEqual(tolerance + 1e-9)
    }
  })

  it('keeps the detail of small handwriting when the tolerance is small', () => {
    // A 1-unit-tall zigzag: all of it is below the old fixed 0.25 tolerance band's mercy.
    const zigzag = Array.from({ length: 21 }, (_, index) => ({ x: index * 0.2, y: index % 2 === 0 ? 0 : 0.2 }))
    expect(simplifyStrokeBlock(zigzag, 0.02)).toHaveLength(21)
  })

  it('drops collinear samples but keeps the endpoints', () => {
    const straight = Array.from({ length: 40 }, (_, index) => ({ x: index, y: 0 }))
    const simplified = simplifyStrokeBlock(straight)
    expect(simplified).toEqual([{ x: 0, y: 0 }, { x: 39, y: 0 }])
  })

  it('keeps a corner', () => {
    const corner = [
      { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 },
      { x: 20, y: 10 }, { x: 20, y: 20 },
    ]
    const simplified = simplifyStrokeBlock(corner)
    expect(simplified.length).toBeGreaterThan(2)
    expect(simplified).toContainEqual({ x: 20, y: 0 })
  })

  it('leaves short strokes alone', () => {
    expect(simplifyStrokeBlock([{ x: 1, y: 1 }, { x: 2, y: 2 }]))
      .toEqual([{ x: 1, y: 1 }, { x: 2, y: 2 }])
  })
})

describe('mergeSelectionRectsBlock', () => {
  /* The exact pair Chromium reports for one line in the middle of a multi-line
     selection: the span's own box, and the taller selection box over it. */
  it('collapses the duplicate rects a selection reports for one line', () => {
    const merged = mergeSelectionRectsBlock([
      { left: 52, top: 126, width: 660, height: 14 },
      { left: 52, top: 125, width: 660, height: 17 },
    ])

    expect(merged).toEqual([{ left: 52, top: 125, width: 660, height: 17 }])
  })

  it('keeps separate lines separate', () => {
    const merged = mergeSelectionRectsBlock([
      { left: 52, top: 107, width: 667, height: 17 },
      { left: 52, top: 126, width: 660, height: 14 },
      { left: 52, top: 125, width: 660, height: 17 },
      { left: 52, top: 161, width: 103, height: 17 },
    ])

    expect(merged).toHaveLength(3)
    expect(merged.map((rect) => rect.height)).toEqual([17, 17, 17])
  })

  /* A two-column page: same band, no horizontal overlap. Merging these would
     paint a highlight straight across the gutter. */
  it('keeps two runs on the same line separate', () => {
    const merged = mergeSelectionRectsBlock([
      { left: 40, top: 100, width: 200, height: 16 },
      { left: 320, top: 100, width: 200, height: 16 },
    ])

    expect(merged).toHaveLength(2)
  })

  it('absorbs a rect reached only after an earlier union grew', () => {
    const merged = mergeSelectionRectsBlock([
      { left: 0, top: 100, width: 100, height: 16 },
      { left: 260, top: 100, width: 100, height: 16 },
      { left: 40, top: 100, width: 280, height: 16 },
    ])

    expect(merged).toEqual([{ left: 0, top: 100, width: 360, height: 16 }])
  })
})
