// Smooth sheets of a drawing: a height over every point of a rectangle of ground, as plain data, and the pure
// geometry that turns one into corners, triangles, light and mesh lines. The renderer only colours what this gives it.
// Rules: docs/reference/blocks/model-diagram-layout.md, "Surfaces".
import type { ModelDiagramColBlock, ModelDiagramVec3Block } from './modelDiagramLayoutBlock'

type V3 = ModelDiagramVec3Block
type Col = ModelDiagramColBlock

/**
 * A surface: a height over every point of a rectangle of ground, drawn as one smooth coloured sheet with a
 * fine mesh on it. It is for a quantity that truly is a function of two ordered numbers (a loss as two
 * scores move); a table whose rows are things with names stays a grid of tiles.
 *
 * The ground is a rectangle `w` by `d` about `c`. It does not lie in the drawing's plane, where the reader
 * looks straight down on it and no height shows: it is leant back by `tilt` and turned by `turn`, so it reads
 * as a landscape seen from above and to one side (see modelDiagramSurfaceAxesBlock). Heights rise along the
 * ground's own "up".
 */
export interface ModelDiagramSurfaceBlock {
  key: string
  /** The middle of its ground rectangle. */
  c: V3
  /** The ground's size: `w` along its first axis (left to right), `d` along its second (front to back). */
  w: number; d: number
  /** How many heights along each axis; at least 2 of each. */
  nx: number; ny: number
  /** `nx * ny` heights in scene units, front row first: `heights[j * nx + i]`, `i` along `w`, `j` along `d`. */
  heights: number[]
  /** Where each column and row stands along its axis, from 0 to 1, rising; left out, they are evenly spaced. */
  us?: number[]; vs?: number[]
  /**
   * One colour for each height, or colours blended by height: the first of `stops` at height `from` and
   * below, the last at `to` and above, the others evenly between (left out: the lowest and the highest
   * height of this surface). `low` and `high` are two stops.
   */
  colors: Col[] | { low: Col; high: Col; from?: number; to?: number } | { stops: Col[]; from?: number; to?: number }
  opacity: number
  /** The mesh drawn on it: lines along every few rows and columns, and round its edge. */
  mesh: boolean
  /** Lines along every `every`-th row and column; left out, about twelve each way. */
  every?: number
  /** The mesh's colour and how strong it is; left out, the background colour at 0.45 (a light line on a light page). */
  line?: Col; lineOpacity?: number
  /** A curtain from its edges down to the ground (a ribbon that stands on its base). */
  skirt?: boolean
  /** How far the ground leans back from the reader, and how far it is turned, in radians; left out, the engine's own. */
  tilt?: number; turn?: number
  /** What a click on it means: it flies to `stop`, and with `sel` it records which height was nearest the click (`j * nx + i`) under that key of the state's `sel`. */
  pick?: { stop: string; sel?: { key: string } }
}

/**
 * The colour stops of a height, low to high, from the theme's own colours: deep blue, teal, green, yellow,
 * warm orange. Every surface that shows "how much" by height uses it.
 */
export const MODEL_DIAGRAM_SURFACE_RAMP_BLOCK: Col[] = ['c4', 'c5', 'c6', 'c8', 'c1']

/**
 * How far along a surface's colours a height is, as which two stops it lies between and how far from the
 * first to the second: `[index of the first, share of the way]`. The renderer blends the two with it.
 */
export function modelDiagramSurfaceStopBlock(colors: Exclude<ModelDiagramSurfaceBlock['colors'], Col[]>, heights: number[], h: number): [number, number] {
  const count = 'stops' in colors ? colors.stops.length : 2
  const from = colors.from ?? Math.min(...heights), to = colors.to ?? Math.max(...heights)
  const t = Math.min(1, Math.max(0, (h - from) / Math.max(1e-9, to - from))) * (count - 1)
  const k = Math.min(count - 2, Math.floor(t))
  return count < 2 ? [0, 0] : [k, t - k]
}
/** The lean and the turn a surface has when it names none: seen from about 30 degrees above its ground, one corner forward. */
export const MODEL_DIAGRAM_SURFACE_TILT_BLOCK = 0.42
export const MODEL_DIAGRAM_SURFACE_TURN_BLOCK = 0.5

/**
 * The three directions of a surface, each of length one: `u` along its ground from left to right, `v` along
 * its ground from front to back, and `up`, the way its heights rise. With no tilt the ground is seen edge on
 * (`up` is the page's up, `v` goes straight into the page); a tilt of a quarter turn lays it flat in the
 * drawing's plane, heights toward the reader, as a grid of tiles is. The turn is about `up`.
 */
export function modelDiagramSurfaceAxesBlock(s: { tilt?: number; turn?: number }): { u: V3; v: V3; up: V3 } {
  const t = s.tilt ?? MODEL_DIAGRAM_SURFACE_TILT_BLOCK, f = s.turn ?? MODEL_DIAGRAM_SURFACE_TURN_BLOCK
  const ct = Math.cos(t), st = Math.sin(t), cf = Math.cos(f), sf = Math.sin(f)
  // before the turn: u = (1, 0, 0), v = (0, st, -ct), up = (0, ct, st)
  return { u: [cf, sf * st, -sf * ct], v: [-sf, cf * st, -cf * ct], up: [0, ct, st] }
}

/**
 * A point of a surface's space: `a` of the way along its ground from left to right and `b` from front to
 * back (each 0 to 1), `h` above the ground. The renderer places every corner of the sheet with this, and the
 * layout places whatever sits on the sheet (a dot, an arrow, a word) with it, so they meet exactly.
 */
export function modelDiagramSurfacePointBlock(s: Pick<ModelDiagramSurfaceBlock, 'c' | 'w' | 'd' | 'tilt' | 'turn'>, a: number, b: number, h = 0): V3 {
  const { u, v, up } = modelDiagramSurfaceAxesBlock(s), x = (a - 0.5) * s.w, y = (b - 0.5) * s.d
  return [s.c[0] + x * u[0] + y * v[0] + h * up[0], s.c[1] + x * u[1] + y * v[1] + h * up[1], s.c[2] + x * u[2] + y * v[2] + h * up[2]]
}

/** Where column `i` and row `j` of a surface stand along its ground, each from 0 to 1. */
export function modelDiagramSurfaceAtBlock(s: Pick<ModelDiagramSurfaceBlock, 'nx' | 'ny' | 'us' | 'vs'>, i: number, j: number): [number, number] {
  return [s.us ? s.us[i] : i / (s.nx - 1), s.vs ? s.vs[j] : j / (s.ny - 1)]
}

/** Every corner of a surface's sheet as a point in the scene, in the order of its heights. */
export function modelDiagramSurfacePointsBlock(s: ModelDiagramSurfaceBlock): V3[] {
  const out: V3[] = []
  for (let j = 0; j < s.ny; j++) for (let i = 0; i < s.nx; i++) {
    const [a, b] = modelDiagramSurfaceAtBlock(s, i, j)
    out.push(modelDiagramSurfacePointBlock(s, a, b, s.heights[j * s.nx + i]))
  }
  return out
}

/**
 * A surface as the triangles and lines the renderer draws, worked out here so it can be checked without a
 * browser. `positions` holds three numbers for each corner; `of` says which height each corner stands for
 * (so which colour it takes); `index` holds three corners for each triangle; `lines` holds six numbers for
 * each stretch of the mesh drawn on it, lifted a hair off the sheet so it shows. A sheet has `nx * ny`
 * corners and two triangles for each cell; a curtain adds four corners and two triangles for each stretch
 * of the edge.
 *
 * `light` is how brightly each corner is lit, 0 to 1: the sheet carries its own light, from the front left
 * and above, so a slope facing it is bright and one facing away is dark and the shape reads without the mesh.
 * Level ground is lit MODEL_DIAGRAM_SURFACE_LEVEL_LIGHT_BLOCK.
 */
export function modelDiagramSurfaceMeshBlock(s: ModelDiagramSurfaceBlock): { positions: number[]; of: number[]; light: number[]; index: number[]; lines: number[] } {
  const { nx, ny } = s, positions: number[] = [], of: number[] = [], light: number[] = [], index: number[] = [], lines: number[] = []
  if (nx < 2 || ny < 2 || s.heights.length !== nx * ny) return { positions, of, light, index, lines }
  const pts = modelDiagramSurfacePointsBlock(s)
  // the slope at each corner, from its neighbours, in the ground's own units; the light falls along SUN
  const x = (i: number) => modelDiagramSurfaceAtBlock(s, i, 0)[0] * s.w, y = (j: number) => modelDiagramSurfaceAtBlock(s, 0, j)[1] * s.d
  const H = (i: number, j: number) => s.heights[j * nx + i]
  pts.forEach((q, k) => {
    const i = k % nx, j = Math.floor(k / nx), i0 = Math.max(0, i - 1), i1 = Math.min(nx - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(ny - 1, j + 1)
    const hx = (H(i1, j) - H(i0, j)) / Math.max(1e-9, x(i1) - x(i0)), hy = (H(i, j1) - H(i, j0)) / Math.max(1e-9, y(j1) - y(j0))
    const n = Math.hypot(hx, hy, 1)
    positions.push(q[0], q[1], q[2]); of.push(k); light.push(Math.min(1, Math.max(0, (-hx * SUN[0] - hy * SUN[1] + SUN[2]) / n)))
  })
  for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1
    index.push(a, b, d, a, d, c)
  }
  if (s.skirt) {
    // round the edge, in order: front, right, back, left; from each stretch straight down to the ground
    const rim: number[] = [], { up } = modelDiagramSurfaceAxesBlock(s)
    for (let i = 0; i < nx; i++) rim.push(i)
    for (let j = 1; j < ny; j++) rim.push(j * nx + nx - 1)
    for (let i = nx - 2; i >= 0; i--) rim.push((ny - 1) * nx + i)
    for (let j = ny - 2; j >= 1; j--) rim.push(j * nx)
    rim.forEach((a, n) => {
      const b = rim[(n + 1) % rim.length], at = positions.length / 3
      for (const k of [a, b]) { positions.push(pts[k][0], pts[k][1], pts[k][2]); of.push(k); light.push(0.55) }
      for (const k of [a, b]) { const h = s.heights[k]; positions.push(pts[k][0] - h * up[0], pts[k][1] - h * up[1], pts[k][2] - h * up[2]); of.push(k); light.push(0.55) }
      index.push(at, at + 1, at + 3, at, at + 3, at + 2)
    })
  }
  if (s.mesh) {
    const every = Math.max(1, Math.round(s.every ?? Math.max(nx, ny) / 12)), { up } = modelDiagramSurfaceAxesBlock(s), LIFT = 0.02
    const seg = (a: V3, b: V3) => { lines.push(a[0] + LIFT * up[0], a[1] + LIFT * up[1], a[2] + LIFT * up[2], b[0] + LIFT * up[0], b[1] + LIFT * up[1], b[2] + LIFT * up[2]) }
    for (let j = 0; j < ny; j++) if (j % every === 0 || j === ny - 1) for (let i = 0; i + 1 < nx; i++) seg(pts[j * nx + i], pts[j * nx + i + 1])
    for (let i = 0; i < nx; i++) if (i % every === 0 || i === nx - 1) for (let j = 0; j + 1 < ny; j++) seg(pts[j * nx + i], pts[(j + 1) * nx + i])
  }
  return { positions, of, light, index, lines }
}
/** Where a surface's light comes from, in its own directions (left to right, front to back, up): the front left, above. */
const SUN: V3 = [-0.55 / Math.hypot(0.55, 0.35, 0.76), -0.35 / Math.hypot(0.55, 0.35, 0.76), 0.76 / Math.hypot(0.55, 0.35, 0.76)]
/** How brightly level ground is lit, 0 to 1. */
export const MODEL_DIAGRAM_SURFACE_LEVEL_LIGHT_BLOCK = SUN[2]
/** How dark the darkest slope is drawn: a corner's colour is multiplied by this plus the rest times its light. */
export const MODEL_DIAGRAM_SURFACE_SHADE_BLOCK = 0.4
