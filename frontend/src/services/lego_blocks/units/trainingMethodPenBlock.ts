// The few ways the parts of a training method put shapes and words into the scene, shared by every one of
// them so that a label of one kind has the same rank and the same behaviour wherever it is drawn. Pure.
import type { ModelDiagramColBlock, ModelDiagramLabelBlock, ModelDiagramVec3Block } from './modelDiagramLayoutBlock'
import type { MethodGivesBlock } from './methodDiagramFormatBlock'
import type { MethodPartContextBlock } from './methodDiagramPartsBlock'
import { TRAINING_AREA_ORDER } from './trainingRunFormatBlock'

type V3 = ModelDiagramVec3Block
type Col = ModelDiagramColBlock

/** The colour of a slope, everywhere in the drawing; and of each area of maths. */
export const TRAINING_SLOPE_COLOUR_BLOCK: Col = 'c2'
export const TRAINING_AREA_SLOT_BLOCK: Record<string, string> = Object.fromEntries(TRAINING_AREA_ORDER.map((a, n) => [a, `c${(n % 8) + 1}`]))

const RANK: Record<string, number> = { ttl: 100, grpl: 90, pill: 80, pu: 55, ex: 55, sl: 55, or: 50, word: 40, ruler: 30 }

export function trainingMethodPenBlock(c: MethodPartContextBlock) {
  const { scene } = c
  /** The tag of a label that shows only in this part's own step. */
  const tag = `step:${c.stop}`
  const lab = (tagged: string, cls: string, x: number, y: number, z: number, parts: [string, string][], more: Partial<ModelDiagramLabelBlock> = {}) => {
    const kind = cls.split(' ')[0]
    scene.labels.push({ p: [x, y, z], cls, parts, tag: tagged, rank: RANK[kind] ?? 60, ...(tagged === '*' ? {} : kind === 'pill' || kind === 'word' || kind === 'ruler' ? { mode: 'fixed' as const } : { mode: 'nudge' as const }), ...more })
  }
  const rod = (a: V3, b: V3, r: number, color: Col, opacity = 1) => { scene.rods.push({ a, b, r, color, opacity }) }
  const thin = (a: V3, b: V3, color: Col, opacity: number) => { scene.lines.push({ a, b, color, opacity }) }
  const caption = (x: number, y: number, kind: 'act' | 'wt', word: string, name: string, lines: string[]) =>
    lab(tag, '', x, y, 0, [[`tag ${kind}`, word], ['nm', name], ...lines.map((l) => ['', l] as [string, string])], { anchor: 'bottom' })
  /** A line through the given points, with an arrow head at its end. */
  const flow = (pts: V3[], color: Col, r = 0.09) => {
    for (let k = 0; k + 1 < pts.length; k++) rod(pts[k], pts[k + 1], r, color)
    const a = pts[pts.length - 2], b = pts[pts.length - 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const dx = ((b[0] - a[0]) / d) * 0.4, dy = ((b[1] - a[1]) / d) * 0.4
    for (const s of [1, -1]) rod(b, [b[0] - dx * 1.6 + s * dy * 0.9, b[1] - dy * 1.6 - s * dx * 0.9, b[2]], r, color)
  }
  return { tag, lab, rod, thin, caption, flow }
}

/** null when `gives` is exactly one of the wanted lists: each place has to give one of the things named for it. */
export const trainingReadsOnlyBlock = (gives: MethodGivesBlock[], ...want: MethodGivesBlock[][]) => gives.length === want.length && want.every((w, i) => w.includes(gives[i]))
