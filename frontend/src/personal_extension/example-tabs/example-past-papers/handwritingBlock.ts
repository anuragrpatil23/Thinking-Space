import type { InkSheetStrokeBlock } from '@/components/kit/DocumentKit'

// A line of handwriting for the made-up tries, drawn from a few strokes a letter. Letters sit on
// a grid 10 high; each is one or more strokes of points.

type Stroke = Array<[x: number, y: number]>
const GLYPHS: Record<string, Stroke[]> = {
  0: [[[3, 0], [1, 1], [0, 5], [1, 9], [3, 10], [5, 9], [6, 5], [5, 1], [3, 0]]],
  1: [[[1, 2], [3, 0], [3, 10]]],
  2: [[[0, 2], [2, 0], [5, 1], [5, 4], [0, 10], [6, 10]]],
  3: [[[0, 1], [3, 0], [5, 2], [2, 5], [5, 7], [3, 10], [0, 9]]],
  4: [[[4, 0], [0, 6], [6, 6]], [[4, 3], [4, 10]]],
  5: [[[5, 0], [1, 0], [0, 4], [4, 4], [6, 7], [3, 10], [0, 9]]],
  6: [[[5, 0], [1, 4], [0, 8], [3, 10], [5, 8], [4, 5], [1, 6]]],
  7: [[[0, 0], [6, 0], [2, 10]]],
  8: [[[5, 2], [3, 0], [1, 2], [5, 7], [3, 10], [0, 8], [5, 2]]],
  9: [[[5, 2], [2, 0], [0, 3], [3, 5], [5, 2], [4, 10]]],
  '(': [[[3, -1], [1, 3], [1, 7], [3, 11]]],
  ')': [[[1, -1], [3, 3], [3, 7], [1, 11]]],
  '-': [[[0, 5], [5, 5]]],
  '+': [[[0, 5], [6, 5]], [[3, 2], [3, 8]]],
  '=': [[[0, 4], [6, 4]], [[0, 7], [6, 7]]],
  ',': [[[1, 9], [0, 12]]],
  '?': [[[0, 2], [2, 0], [5, 1], [4, 4], [2, 6], [2, 7]], [[2, 9.6], [2.2, 10]]],
  λ: [[[0, 0], [2, 1], [6, 10]], [[3, 4], [0, 10]]],
  A: [[[0, 10], [3, 0], [6, 10]], [[1, 6], [5, 6]]],
  P: [[[0, 10], [0, 0], [4, 0], [5, 3], [3, 5], [0, 5]]],
  D: [[[0, 0], [0, 10], [3, 10], [6, 5], [3, 0], [0, 0]]],
  v: [[[0, 4], [2, 10], [5, 4]]],
  x: [[[0, 4], [5, 10]], [[5, 4], [0, 10]]],
  y: [[[0, 4], [2, 8]], [[5, 4], [1, 13]]],
  a: [[[5, 5], [2, 4], [0, 7], [2, 10], [5, 8], [5, 4], [6, 10]]],
  n: [[[0, 4], [0, 10], [1, 5], [4, 4], [5, 10]]],
  d: [[[5, 6], [2, 5], [0, 8], [2, 10], [5, 8], [5, 0], [5.5, 10]]],
}

/** A small, steady wobble: the same writing every time the files are made. */
const wobble = (seed: number) => Math.sin(seed * 12.9898) * 0.35

/** Lines of writing, each with where it starts on the sheet. `²` is written small and high. */
export function writeByHand(lines: Array<[x: number, y: number, text: string]>, at: number): InkSheetStrokeBlock[] {
  const strokes: InkSheetStrokeBlock[] = []
  let seed = 1
  for (const [left, top, text] of lines) {
    let x = left
    for (const char of text) {
      if (char === ' ') { x += 20; continue }
      const small = char === '²'
      const size = small ? 2 : 4
      const glyph = GLYPHS[small ? '2' : char]
      if (!glyph) continue
      for (const shape of glyph) {
        seed += 1
        // Points between the corners, so the pen's line bends instead of breaking.
        const points = shape.flatMap(([px, py], index): Stroke => {
          const next = shape[index + 1]
          const here: [number, number] = [px + wobble(seed + index), py + wobble(seed * 3 + index)]
          return next ? [here, [(px + next[0]) / 2 + wobble(seed + index * 7) * 0.6, (py + next[1]) / 2 + wobble(seed * 5 + index) * 0.6]] : [here]
        }).map(([px, py]): [number, number] => [x + px * size + py * -0.35, top + (small ? -8 : 0) + py * size])
        const xs = points.map(point => point[0])
        const ys = points.map(point => point[1])
        const [x0, y0] = [Math.min(...xs), Math.min(...ys)]
        strokes.push({
          id: `sample-${strokes.length + 1}`, anchorText: '', anchorContext: 'sheet', type: 'freedraw',
          x: x0, y: y0, width: Math.max(...xs) - x0, height: Math.max(...ys) - y0,
          points: points.map(([px, py]): [number, number] => [Math.round((px - points[0][0]) * 10) / 10, Math.round((py - points[0][1]) * 10) / 10]),
          pressures: points.map(() => 0.5), simulatePressure: true, strokeColor: 'black', strokeWidth: 2.4, opacity: 100, createdAt: at,
        })
        const stroke = strokes[strokes.length - 1]
        // A stroke's own place is where the pen came down.
        stroke.x = Math.round(points[0][0] * 10) / 10
        stroke.y = Math.round(points[0][1] * 10) / 10
      }
      x += (small ? 6 : 7.6) * size
    }
  }
  return strokes
}
