// Handwriting on a sheet of its own: strokes measured on a sheet 1000 units wide, so what is
// written on an iPad reads the same on a Mac or a phone. The strokes are the app's one kind
// (inkStrokeBlock.ts), kept in a note's own ```ink block (inkFencedBlock.ts).

import { createInkStrokeIdBlock, type InkStroke } from '@/services/lego_blocks/units/inkStrokeBlock'

export const INK_SHEET_WIDTH_BLOCK = 1000
/** The space kept free under the lowest stroke, so there is always room for the next line. */
const ROOM_BELOW = 260

export type InkSheetStrokeBlock = InkStroke

type InkShapeBlock = Pick<InkStroke, 'x' | 'y' | 'width' | 'height' | 'points' | 'pressures' | 'simulatePressure'>

const scaled = <S extends InkShapeBlock>(shape: S, by: number): S => ({
  ...shape,
  x: shape.x * by,
  y: shape.y * by,
  width: shape.width * by,
  height: shape.height * by,
  points: shape.points.map(([x, y]) => [x * by, y * by] as [number, number]),
})

/** A stroke as drawn on a sheet `width` pixels wide, in the sheet's own units. */
export function inkToSheetBlock(drawn: InkShapeBlock, width: number, strokeWidth: number, now = Date.now()): InkSheetStrokeBlock {
  const { x, y, width: w, height, points, pressures, simulatePressure } = scaled(drawn, INK_SHEET_WIDTH_BLOCK / width)
  return {
    id: createInkStrokeIdBlock(), anchorText: '', anchorContext: 'sheet', type: 'freedraw',
    x, y, width: w, height, points, pressures, simulatePressure,
    // The sheet draws its ink in the theme's colour, so what is kept is only a fallback for other readers.
    strokeColor: '#1f2937', strokeWidth, opacity: 100, createdAt: now,
  }
}

/** The same stroke in pixels, on a sheet `width` pixels wide. */
export function inkFromSheetBlock(stroke: InkSheetStrokeBlock, width: number, color: string): InkSheetStrokeBlock {
  const by = width / INK_SHEET_WIDTH_BLOCK
  return { ...scaled(stroke, by), strokeColor: color, strokeWidth: stroke.strokeWidth * by }
}

/** How tall the sheet is, in its own units: at least `least`, and always with room under the writing. */
export function inkSheetHeightBlock(strokes: readonly InkSheetStrokeBlock[], least: number, reading = false): number {
  const lowest = strokes.reduce((low, stroke) => Math.max(low, stroke.y + stroke.height), 0)
  return Math.max(reading ? Math.min(least, lowest + 40) : least, lowest + (reading ? 40 : ROOM_BELOW))
}
