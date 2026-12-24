// How the parts of a model drawing put lines and words into the scene, so that a label of one kind has the
// same rank and gives way in the same manner wherever it is drawn. Pure.
import type { ModelSpec } from './modelDiagramFormatBlock'
import type { ModelDiagramPlanBlock } from './modelDiagramPlanBlock'
import type { ModelDiagramLayoutStateBlock, ModelDiagramReadingsBlock } from './modelDiagramReadingsBlock'
import type { ModelDiagramColBlock, ModelDiagramLabelBlock, ModelDiagramSceneBlock, ModelDiagramVec3Block } from './modelDiagramSceneBlock'
import type { ModelDiagramWorkingBlock } from './modelDiagramWorkingsBlock'

type V3 = ModelDiagramVec3Block
type Col = ModelDiagramColBlock

/** A drawing being made: what every part of it reads, the pen, and the scene it is drawn into. */
export interface ModelDiagramDrawingBlock {
  spec: ModelSpec
  plan: ModelDiagramPlanBlock
  state: ModelDiagramLayoutStateBlock
  readings: ModelDiagramReadingsBlock
  steps: Map<string, ModelDiagramWorkingBlock>
  /** The stop in focus, when the model has it. */
  focus: string | null
  scene: ModelDiagramSceneBlock
  pen: ModelDiagramPenBlock
}
export type ModelDiagramPenBlock = ReturnType<typeof modelDiagramPenBlock>

/** Which label wins a place, by its kind. */
const RANK: Record<string, number> = { ttl: 100, grpl: 90, pill: 80, eqn: 70, pu: 55, ex: 55, or: 50, word: 40, ruler: 30 }

/** The point `d` along the way from `a` to `b`. */
export const modelDiagramTowardBlock = (a: V3, b: V3, d: number): V3 => {
  const k = d / (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) || 1)
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
}

export function modelDiagramPenBlock(scene: ModelDiagramSceneBlock) {
  const lab = (tag: string, cls: string, x: number, y: number, z: number, parts: [string, string][], more: Partial<ModelDiagramLabelBlock> = {}) => {
    const first = cls.split(' ')[0]
    const l: ModelDiagramLabelBlock = { p: [x, y, z], cls, parts, tag, rank: RANK[first] ?? 60, ...(first === 'ttl' ? { mode: 'slide' as const } : tag === '*' ? {} : first === 'pill' || first === 'word' || first === 'ruler' ? { mode: 'fixed' as const } : { mode: 'nudge' as const }), ...more }
    scene.labels.push(l); return l
  }
  const rod = (a: V3, b: V3, r: number, color: Col, opacity: number) => { scene.rods.push({ a, b, r, color, opacity }) }
  const thin = (a: V3, b: V3, color: Col, opacity: number) => { scene.lines.push({ a, b, color, opacity }) }
  /** A thick line through the given points. */
  const path = (points: V3[], color: Col) => { for (let q = 0; q < points.length - 1; q++) rod(points[q], points[q + 1], 0.07, color, 1) }
  /** The edges of a box. */
  const wire = (c: V3, w: number, h: number, d: number, color: Col, opacity: number) => {
    const [x0, x1, y0, y1, z0, z1] = [c[0] - w / 2, c[0] + w / 2, c[1] - h / 2, c[1] + h / 2, c[2] - d / 2, c[2] + d / 2]
    for (const z of [z0, z1]) { thin([x0, y0, z], [x1, y0, z], color, opacity); thin([x1, y0, z], [x1, y1, z], color, opacity); thin([x1, y1, z], [x0, y1, z], color, opacity); thin([x0, y1, z], [x0, y0, z], color, opacity) }
    for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) thin([x, y, z0], [x, y, z1], color, opacity)
  }
  return { lab, rod, thin, path, wire }
}
