// The room a step takes in a model drawing, and where the camera looks for it. Pure.
import { isModelMixUnitBlock } from './modelDiagramMixStepsBlock'
import type { ModelDiagramBarsBlock } from './modelDiagramBarsBlock'
import type { ModelDiagramFrameBlock, ModelDiagramPassStateBlock } from './modelDiagramSceneBlock'
import type { ModelDiagramWorkingBlock } from './modelDiagramWorkingsBlock'

/** Left, right, bottom, top. */
export type ModelDiagramRectBlock = [number, number, number, number]
type Rect = ModelDiagramRectBlock

/** Take in one more rectangle around a step. */
export function growModelDiagramRoomBlock(st: ModelDiagramWorkingBlock, x0: number, x1: number, y0: number, y1: number) {
  const e = st.extra ?? [x0, x1, y0, y1]
  st.extra = [Math.min(e[0], x0), Math.max(e[1], x1), Math.min(e[2], y0), Math.max(e[3], y1)]
}

/** Where the camera looks for one stop: its unit, the bars it reads and the bar it makes. */
export function modelDiagramFrameOfBlock(st: ModelDiagramWorkingBlock, bars: ModelDiagramBarsBlock): ModelDiagramFrameBlock {
  const { ux, uy } = st.s
  const xs = [ux - 2.6, ux + 2.6], ys = [uy - st.half - 1.2, uy + st.half + 1.6]
  for (const k of st.inKeys.concat([st.s.key])) {
    const b = bars.get(k)!
    if ((st.s.unit === 'sum' || st.s.unit === 'blend') && Math.abs(b.cx - ux) + Math.abs(b.cy - uy) > 20) continue
    xs.push(b.cx - b.w / 2 - 1.6, b.cx + b.w / 2 + 1.6); ys.push(b.cy - b.h / 2 - 1.0, b.cy + b.h / 2 + 1.9)
  }
  if (st.s.unit === 'sum') { xs.push(ux - 7, ux + 7); ys.push(uy - 4.5, uy + 4.5) }
  if (st.extra) { xs.push(st.extra[0], st.extra[1]); ys.push(st.extra[2], st.extra[3]) }
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, hw: (x1 - x0) / 2, hh: (y1 - y0) / 2 }
}

/** The written-out sum is docked in the stage's top left corner; the step keeps a band clear above itself so the camera leaves that corner empty. */
export function growModelDiagramDockBlock(st: ModelDiagramWorkingBlock, bars: ModelDiagramBarsBlock) {
  const f = modelDiagramFrameOfBlock(st, bars), left = f.cx - f.hw, top = f.cy + f.hh
  growModelDiagramRoomBlock(st, left, left + 11, top, top + 4.0)
}

/**
 * Space the numbers inside the step in focus, and return the room it takes. Each of its numbers sits beside a
 * line, so they cannot be moved apart on screen afterwards: they are spaced here instead, by the distance the
 * camera will take, so that no two touch.
 */
export function openModelDiagramStepBlock(st: ModelDiagramWorkingBlock, bars: ModelDiagramBarsBlock, stage: ModelDiagramPassStateBlock['stage']): Rect {
  const { ux, uy } = st.s, base = st.extra, STAGE = stage?.h || 785, PILL = 19.5, ASPECT = stage ? stage.w / stage.h : 16 / 8.6
  const around = () => {
    // what the unit will add around itself once drawn: its written-out sum, its table of weights, its bend
    if (st.EL.kind === 'linear') {
      if (st.EL.W?.length) growModelDiagramRoomBlock(st, ux - 0.2 - 5.6, ux - 0.2 + 4.6, uy - st.half - 4.4 - 2.9, uy - st.half - 4.4)
    }
    if (st.s.unit === 'relu') growModelDiagramRoomBlock(st, ux - 1.85 - 0.5, ux - 1.85 + 3.4 + 6.6, uy - st.half - 1.7, uy + st.half + 2.0 + 2.1 + 0.9)
    if (st.EL.kind === 'linear' && st.shown.length > 1) growModelDiagramDockBlock(st, bars)
  }
  for (let pass = 0; pass < 3 && st.n > 1; pass++) {
    st.extra = base
    around()
    const f = modelDiagramFrameOfBlock(st, bars), eff = Math.max(f.hh, f.hw / ASPECT) * 1.06
    st.sp = Math.max(st.sp, ((isModelMixUnitBlock(st.s.unit) ? 1.35 : 1) * PILL * 2 * eff) / STAGE); st.y0 = ((st.n - 1) / 2) * st.sp; st.half = Math.max(st.y0 + 0.5, 1.25)
  }
  // The room the step in focus takes, with its numbers, its table and its sums: a neighbour's working part inside it is not drawn.
  st.extra = base; around()
  const e = st.extra as Rect | null
  const box: Rect = [Math.min(ux - 3.4, e ? e[0] : Infinity), Math.max(ux + 2.0, e ? e[1] : -Infinity), Math.min(uy - st.half - 0.5, e ? e[2] : Infinity), Math.max(uy + st.half + 1.7, e ? e[3] : -Infinity)]
  st.extra = base
  return box
}
