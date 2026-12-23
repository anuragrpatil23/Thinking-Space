import { describe, expect, it } from 'vitest'
import {
  MODEL_DIAGRAM_SURFACE_LEVEL_LIGHT_BLOCK, MODEL_DIAGRAM_SURFACE_RAMP_BLOCK, MODEL_DIAGRAM_SURFACE_TILT_BLOCK, MODEL_DIAGRAM_SURFACE_TURN_BLOCK, modelDiagramSurfaceStopBlock,
  modelDiagramSurfaceAtBlock, modelDiagramSurfaceAxesBlock, modelDiagramSurfaceMeshBlock, modelDiagramSurfacePointBlock, modelDiagramSurfacePointsBlock,
  type ModelDiagramSurfaceBlock,
} from '../src/services/lego_blocks/units/modelDiagramSurfaceBlock'
import type { ModelDiagramVec3Block } from '../src/services/lego_blocks/units/modelDiagramLayoutBlock'

type V3 = ModelDiagramVec3Block
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const near = (a: V3, b: V3) => a.forEach((x, k) => expect(x).toBeCloseTo(b[k], 9))

const sheet = (more: Partial<ModelDiagramSurfaceBlock> = {}): ModelDiagramSurfaceBlock => ({
  key: 's', c: [10, 20, 3], w: 8, d: 6, nx: 5, ny: 4,
  heights: Array.from({ length: 20 }, (_, k) => (k % 5) * 0.5 + Math.floor(k / 5)),
  colors: { low: 'tile', high: 'bar' }, opacity: 0.9, mesh: true, ...more,
})

describe('a surface\'s directions', () => {
  it('are three directions of length one, square to each other, in the usual hand', () => {
    for (const s of [{}, { tilt: 0 }, { tilt: 1.1, turn: -0.7 }, { tilt: Math.PI / 2, turn: 0 }]) {
      const { u, v, up } = modelDiagramSurfaceAxesBlock(s)
      for (const a of [u, v, up]) expect(dot(a, a)).toBeCloseTo(1, 12)
      expect(dot(u, v)).toBeCloseTo(0, 12); expect(dot(u, up)).toBeCloseTo(0, 12); expect(dot(v, up)).toBeCloseTo(0, 12)
      near(cross(u, v), up)
    }
  })

  it('stand the ground edge on with no tilt, and lay it in the drawing\'s plane with a quarter turn of tilt', () => {
    // no tilt: heights go up the page, the ground goes straight into it
    const edge = modelDiagramSurfaceAxesBlock({ tilt: 0, turn: 0 })
    near(edge.u, [1, 0, 0]); near(edge.up, [0, 1, 0]); near(edge.v, [0, 0, -1])
    // a quarter turn: heights come toward the reader, as a grid's tiles do
    const flat = modelDiagramSurfaceAxesBlock({ tilt: Math.PI / 2, turn: 0 })
    near(flat.u, [1, 0, 0]); near(flat.up, [0, 0, 1]); near(flat.v, [0, 1, 0])
  })

  it('by default show the ground from about 30 degrees above it, with its heights still rising up the page', () => {
    const { u, up } = modelDiagramSurfaceAxesBlock({})
    expect(modelDiagramSurfaceAxesBlock({})).toEqual(modelDiagramSurfaceAxesBlock({ tilt: MODEL_DIAGRAM_SURFACE_TILT_BLOCK, turn: MODEL_DIAGRAM_SURFACE_TURN_BLOCK }))
    // the renderer's camera looks along this line (its TILT)
    const len = Math.hypot(-0.15, 0.17, 1), eye: V3 = [-0.15 / len, 0.17 / len, 1 / len]
    const above = (Math.asin(dot(up, eye)) * 180) / Math.PI
    expect(above).toBeGreaterThan(25); expect(above).toBeLessThan(40)
    expect(up[1]).toBeGreaterThan(0.85)
    // turned, so both ground axes are seen at a slant, and left to right is still left to right
    expect(u[0]).toBeGreaterThan(0.8); expect(Math.abs(u[2])).toBeGreaterThan(0.3)
  })
})

describe('a surface\'s points', () => {
  it('put the middle of the ground at its centre, and heights along its own up', () => {
    const s = sheet(), { u, v, up } = modelDiagramSurfaceAxesBlock(s)
    near(modelDiagramSurfacePointBlock(s, 0.5, 0.5), s.c)
    near(modelDiagramSurfacePointBlock(s, 0.5, 0.5, 2), [s.c[0] + 2 * up[0], s.c[1] + 2 * up[1], s.c[2] + 2 * up[2]])
    // corner to corner along each side is the ground's size
    const a = modelDiagramSurfacePointBlock(s, 0, 0), b = modelDiagramSurfacePointBlock(s, 1, 0), c = modelDiagramSurfacePointBlock(s, 0, 1)
    near([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [8 * u[0], 8 * u[1], 8 * u[2]])
    near([c[0] - a[0], c[1] - a[1], c[2] - a[2]], [6 * v[0], 6 * v[1], 6 * v[2]])
  })

  it('are one for each height, front row first, each at its own height above the ground', () => {
    const s = sheet(), pts = modelDiagramSurfacePointsBlock(s), { up } = modelDiagramSurfaceAxesBlock(s)
    expect(pts).toHaveLength(20)
    for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) {
      const k = j * 5 + i, ground = modelDiagramSurfacePointBlock(s, i / 4, j / 3)
      expect(dot([pts[k][0] - ground[0], pts[k][1] - ground[1], pts[k][2] - ground[2]], up)).toBeCloseTo(s.heights[k], 9)
      near(pts[k], modelDiagramSurfacePointBlock(s, i / 4, j / 3, s.heights[k]))
    }
  })

  it('stand where `us` and `vs` say when the columns or rows are not evenly spaced', () => {
    const s = sheet({ us: [0, 0.1, 0.2, 0.6, 1], vs: [0, 0.5, 0.75, 1] })
    expect(modelDiagramSurfaceAtBlock(s, 3, 2)).toEqual([0.6, 0.75])
    expect(modelDiagramSurfaceAtBlock(sheet(), 3, 2)).toEqual([0.75, 2 / 3])
    near(modelDiagramSurfacePointsBlock(s)[2 * 5 + 3], modelDiagramSurfacePointBlock(s, 0.6, 0.75, s.heights[13]))
  })
})

describe('a surface as triangles and lines', () => {
  it('has a corner for each height and two triangles for each cell', () => {
    const s = sheet({ mesh: false }), m = modelDiagramSurfaceMeshBlock(s)
    expect(m.positions).toHaveLength(20 * 3)
    expect(m.of).toEqual(Array.from({ length: 20 }, (_, k) => k))
    expect(m.index).toHaveLength(4 * 3 * 2 * 3)
    expect(Math.max(...m.index)).toBe(19)
    expect(m.lines).toEqual([])
    // every triangle has three different corners, and every corner is used
    for (let k = 0; k < m.index.length; k += 3) expect(new Set(m.index.slice(k, k + 3)).size).toBe(3)
    expect(new Set(m.index).size).toBe(20)
    const pts = modelDiagramSurfacePointsBlock(s)
    pts.forEach((q, k) => near([m.positions[3 * k], m.positions[3 * k + 1], m.positions[3 * k + 2]], q))
  })

  it('draws the mesh along every few rows and columns, and always round the edge', () => {
    const s = sheet({ nx: 9, ny: 9, heights: new Array(81).fill(1), every: 4 }), m = modelDiagramSurfaceMeshBlock(s)
    // rows 0, 4, 8 and columns 0, 4, 8: three lines each way, eight stretches each
    expect(m.lines).toHaveLength((3 * 8 + 3 * 8) * 6)
    // with no `every`, about twelve each way: every row and column of a small sheet
    expect(modelDiagramSurfaceMeshBlock(sheet()).lines).toHaveLength((4 * 4 + 5 * 3) * 6)
    // a sheet of 49 a side: every fourth
    const big = modelDiagramSurfaceMeshBlock(sheet({ nx: 49, ny: 49, heights: new Array(49 * 49).fill(0) }))
    expect(big.lines).toHaveLength((13 * 48 + 13 * 48) * 6)
    expect(big.index).toHaveLength(48 * 48 * 6)
  })

  it('hangs a curtain from the edge down to the ground when asked', () => {
    const s = sheet({ skirt: true, mesh: false }), plain = modelDiagramSurfaceMeshBlock(sheet({ mesh: false })), m = modelDiagramSurfaceMeshBlock(s)
    const edge = 2 * (5 - 1) + 2 * (4 - 1)
    expect(m.positions.length - plain.positions.length).toBe(edge * 4 * 3)
    expect(m.index.length - plain.index.length).toBe(edge * 2 * 3)
    // each curtain corner is an edge corner, or the point of the ground straight under it
    const { up } = modelDiagramSurfaceAxesBlock(s), pts = modelDiagramSurfacePointsBlock(s)
    for (let n = 20; n < m.of.length; n++) {
      const k = m.of[n], q: V3 = [m.positions[3 * n], m.positions[3 * n + 1], m.positions[3 * n + 2]]
      const i = k % 5, j = Math.floor(k / 5)
      expect(i === 0 || i === 4 || j === 0 || j === 3).toBe(true)
      const h = dot([q[0] - pts[k][0], q[1] - pts[k][1], q[2] - pts[k][2]], up)
      expect(Math.abs(h) < 1e-9 || Math.abs(h + s.heights[k]) < 1e-9).toBe(true)
    }
  })

  it('draws nothing for a sheet whose heights do not fit its size', () => {
    expect(modelDiagramSurfaceMeshBlock(sheet({ heights: [1, 2, 3] })).index).toEqual([])
    expect(modelDiagramSurfaceMeshBlock(sheet({ nx: 1, heights: [1, 2, 3, 4] })).index).toEqual([])
  })
})

describe('a surface\'s colours and light', () => {
  it('places a height along the colour stops: which two it lies between, and how far', () => {
    const five = { stops: MODEL_DIAGRAM_SURFACE_RAMP_BLOCK, from: 0, to: 8 }
    expect(MODEL_DIAGRAM_SURFACE_RAMP_BLOCK).toHaveLength(5)
    expect(modelDiagramSurfaceStopBlock(five, [], 0)).toEqual([0, 0])
    expect(modelDiagramSurfaceStopBlock(five, [], 1)).toEqual([0, 0.5])
    expect(modelDiagramSurfaceStopBlock(five, [], 5)).toEqual([2, 0.5])
    // the top, and anything past either end, takes the last or the first stop whole
    expect(modelDiagramSurfaceStopBlock(five, [], 8)).toEqual([3, 1])
    expect(modelDiagramSurfaceStopBlock(five, [], 99)).toEqual([3, 1])
    expect(modelDiagramSurfaceStopBlock(five, [], -3)).toEqual([0, 0])
    // with no ends named, the surface's own lowest and highest heights are the ends
    expect(modelDiagramSurfaceStopBlock({ stops: ['c4', 'c6', 'c1'] }, [2, 4, 6], 5)).toEqual([1, 0.5])
    // two colours are two stops
    expect(modelDiagramSurfaceStopBlock({ low: 'tile', high: 'bar' }, [0, 10], 2.5)).toEqual([0, 0.25])
  })

  it('lights level ground evenly, a slope facing the front left more and one facing away less', () => {
    const level = modelDiagramSurfaceMeshBlock(sheet({ heights: new Array(20).fill(2) }))
    expect(level.light).toHaveLength(20)
    for (const l of level.light) expect(l).toBeCloseTo(MODEL_DIAGRAM_SURFACE_LEVEL_LIGHT_BLOCK, 12)
    // rising to the right: the slope faces left, toward the light
    const facing = modelDiagramSurfaceMeshBlock(sheet({ heights: Array.from({ length: 20 }, (_, k) => (k % 5) * 2) }))
    // rising to the left: it faces away
    const away = modelDiagramSurfaceMeshBlock(sheet({ heights: Array.from({ length: 20 }, (_, k) => (4 - (k % 5)) * 2) }))
    for (let k = 0; k < 20; k++) {
      expect(facing.light[k]).toBeGreaterThan(MODEL_DIAGRAM_SURFACE_LEVEL_LIGHT_BLOCK + 0.05)
      expect(away.light[k]).toBeLessThan(MODEL_DIAGRAM_SURFACE_LEVEL_LIGHT_BLOCK - 0.3)
      expect(facing.light[k]).toBeLessThanOrEqual(1); expect(away.light[k]).toBeGreaterThanOrEqual(0)
    }
    // a bowl has both: its light differs by a good deal from one side to the other, so the shape reads without the mesh
    const n = 21, bowl = modelDiagramSurfaceMeshBlock(sheet({ nx: n, ny: n, w: 10, d: 10, heights: Array.from({ length: n * n }, (_, k) => 0.08 * (((k % n) - 10) ** 2 + (Math.floor(k / n) - 10) ** 2)) }))
    expect(Math.max(...bowl.light) - Math.min(...bowl.light)).toBeGreaterThan(0.5)
    // a curtain's corners carry a light too, one for each
    const hung = modelDiagramSurfaceMeshBlock(sheet({ skirt: true }))
    expect(hung.light).toHaveLength(hung.positions.length / 3)
  })

  it('lifts the mesh a hair off the sheet, along the sheet\'s own up', () => {
    const s = sheet({ nx: 2, ny: 2, heights: [1, 1, 1, 1] }), m = modelDiagramSurfaceMeshBlock(s), { up } = modelDiagramSurfaceAxesBlock(s)
    const first: V3 = [m.lines[0], m.lines[1], m.lines[2]], corner = modelDiagramSurfacePointsBlock(s)[0]
    near([first[0] - corner[0], first[1] - corner[1], first[2] - corner[2]], [0.02 * up[0], 0.02 * up[1], 0.02 * up[2]])
  })
})
