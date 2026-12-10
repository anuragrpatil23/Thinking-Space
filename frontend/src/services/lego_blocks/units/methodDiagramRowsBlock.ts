// Where the parts of a method stand when its file says which row each is in: the rows from the top, each in the
// order its parts are listed (a row that comes back runs right to left), and every side piece beside its part.
// Positions are worked out from the parts' sizes alone, so the file holds the author's choices and no numbers.
// Also the path of a line between two parts, from where they stand. Pure.
import type { MethodSpec } from './methodDiagramFormatBlock'
import type { ModelDiagramVec3Block } from './modelDiagramLayoutBlock'
import type { MethodBoxBlock, MethodShapeBlock } from './methodDiagramPartsBlock'

type V3 = ModelDiagramVec3Block

/** The space between two parts in a row, between a part and a side piece (its title stands in it), and between rows. */
const GAP_X = 5
const GAP_SIDE = 8.5
const GAP_ROW = 11

export interface MethodPlacedBoxBlock extends MethodBoxBlock { row: number }

interface Cluster { at: Map<string, { dx: number; dy: number }>; l: number; r: number; b: number; t: number }

/** Every part that has a size, where it stands. A part without one (its data is absent) stands nowhere, and neither do its side pieces. */
export function placeMethodRowsBlock(spec: MethodSpec, sizes: Map<string, MethodShapeBlock | null>): Map<string, MethodPlacedBoxBlock> {
  // a part with its side pieces, and theirs, as one block measured from the part's own middle
  const cluster = (id: string): Cluster | null => {
    const s = sizes.get(id)
    if (!s) return null
    const c: Cluster = { at: new Map([[id, { dx: 0, dy: 0 }]]), l: -s.w / 2, r: s.w / 2, b: -s.h / 2, t: s.h / 2 }
    for (const p of spec.parts) {
      if (p.side_of !== id) continue
      const sub = cluster(p.id)
      if (!sub) continue
      const side = p.side ?? 'above'
      const dx = side === 'left' ? c.l - GAP_X - sub.r : side === 'right' ? c.r + GAP_X - sub.l : -(sub.l + sub.r) / 2
      const dy = side === 'above' ? c.t + GAP_SIDE - sub.b : side === 'below' ? c.b - GAP_SIDE - sub.t : -(sub.b + sub.t) / 2
      for (const [k, v] of sub.at) c.at.set(k, { dx: v.dx + dx, dy: v.dy + dy })
      c.l = Math.min(c.l, sub.l + dx); c.r = Math.max(c.r, sub.r + dx); c.b = Math.min(c.b, sub.b + dy); c.t = Math.max(c.t, sub.t + dy)
    }
    return c
  }
  const boxes = new Map<string, MethodPlacedBoxBlock>()
  let y = 0, under = 0, farRight = 0
  for (const [n, row] of (spec.rows ?? []).entries()) {
    const blocks = row.parts.map((id) => ({ id, c: cluster(id) })).filter((x): x is { id: string; c: Cluster } => !!x.c)
    if (!blocks.length) continue
    const t = Math.max(...blocks.map((x) => x.c.t)), b = Math.min(...blocks.map((x) => x.c.b))
    if (boxes.size) y = under - GAP_ROW - t
    under = y + b
    // a row that comes back starts under the right edge of the part its first part reads; any other starts at the left
    const reads = spec.parts.find((p) => p.id === blocks[0].id)?.in.map((id) => boxes.get(id)).find((box) => !!box)
    let x = row.direction === 'left' ? (reads ? reads.x + reads.w / 2 : farRight) : 0
    for (const { c } of blocks) {
      const mx = row.direction === 'left' ? x - c.r : x - c.l
      for (const [id, v] of c.at) { const s = sizes.get(id)!; boxes.set(id, { x: mx + v.dx, y: y + v.dy, w: s.w, h: s.h, row: n }) }
      x += (row.direction === 'left' ? -1 : 1) * (c.r - c.l + GAP_X)
      farRight = Math.max(farRight, mx + c.r)
    }
  }
  return boxes
}

/**
 * The path of a line from one part to another, from where they stand: straight across between parts side by side,
 * straight up or down between parts one above the other, and otherwise across first and then up or down.
 */
export function routeMethodJoinBlock(from: MethodBoxBlock, to: MethodBoxBlock): V3[] {
  const EDGE = 0.6
  const lapX = Math.min(from.x + from.w / 2, to.x + to.w / 2) - Math.max(from.x - from.w / 2, to.x - to.w / 2)
  const lapY = Math.min(from.y + from.h / 2, to.y + to.h / 2) - Math.max(from.y - from.h / 2, to.y - to.h / 2)
  const within = (v: number, box: number, half: number) => Math.abs(v - box) < half - 0.5
  if (lapX > 1 && lapY <= 0) {
    const dir = to.y > from.y ? 1 : -1
    // one straight line where the two overlap, at the middle of whichever is narrower when that falls inside the other
    const x = within(to.x, from.x, from.w / 2) ? to.x : within(from.x, to.x, to.w / 2) ? from.x : (Math.max(from.x - from.w / 2, to.x - to.w / 2) + Math.min(from.x + from.w / 2, to.x + to.w / 2)) / 2
    return [[x, from.y + dir * (from.h / 2 + EDGE), 0.2], [x, to.y - dir * (to.h / 2 + EDGE), 0.2]]
  }
  const dir = to.x > from.x ? 1 : -1
  const a: V3 = [from.x + dir * (from.w / 2 + EDGE), from.y, 0.2]
  if (lapY > 0) {
    const b: V3 = [to.x - dir * (to.w / 2 + EDGE), within(from.y, to.y, to.h / 2) ? from.y : to.y, 0.2]
    if (a[1] === b[1]) return [a, b]
    if (within(b[1], from.y, from.h / 2)) return [[a[0], b[1], 0.2], b]
    const mid = (a[0] + b[0]) / 2
    return [a, [mid, a[1], 0.2], [mid, b[1], 0.2], b]
  }
  const up = to.y > from.y ? 1 : -1
  return [a, [to.x, from.y, 0.2], [to.x, to.y - up * (to.h / 2 + EDGE), 0.2]]
}
