// The layout engine for model diagrams: a checked spec (and, when there are
// any, the real numbers for one input) goes in, and a 3D scene comes out as
// plain data. Nothing here touches the browser or three.js, so every placement
// rule can be tested on its own; the renderer only draws what this gives it.
//
// Notes: docs/reference/blocks/model-diagram-layout.md. The look and
// the placement rules are those of the hand-built gpt-with-sparse-network.html,
// made general: x is the flow through the steps, y is width and the branches
// above the stream, z is the stack (the batch behind each bar).
//
// The work is in the files this one calls, in this order: the plan (where everything stands), the readings
// (the saved numbers), the workings (each step's arithmetic), then what is drawn from them.
import { drawModelDiagramBarsBlock } from './modelDiagramBarsBlock'
import { modelDiagramOpenCardBlock, writeModelDiagramCardsBlock, writeModelDiagramStepCardsBlock } from './modelDiagramCardsBlock'
import type { ModelSpec, ModelValues } from './modelDiagramFormatBlock'
import { drawModelDiagramPartsBlock, type ModelDiagramPartBlock } from './modelDiagramPartsBlock'
import { modelDiagramPenBlock, type ModelDiagramDrawingBlock } from './modelDiagramPenBlock'
import { modelDiagramPlanOfBlock, modelDiagramSpecStepBlock, type ModelDiagramPlanBlock } from './modelDiagramPlanBlock'
import { readModelDiagramNumbersBlock, type ModelDiagramLayoutStateBlock } from './modelDiagramReadingsBlock'
import { growModelDiagramDockBlock, modelDiagramFrameOfBlock } from './modelDiagramRoomBlock'
import { drawModelDiagramRoutesBlock } from './modelDiagramRoutesBlock'
import type { ModelDiagramFrameBlock, ModelDiagramSceneBlock } from './modelDiagramSceneBlock'
import { drawModelDiagramUnitsBlock } from './modelDiagramUnitsBlock'
import { modelDiagramWorkingsBlock } from './modelDiagramWorkingsBlock'

/** The stops of a model, in strip order, without laying anything out. */
export function modelDiagramStopsBlock(spec: ModelSpec): { id: string; opId: string; part: string; specStep: number }[] {
  const plan = modelDiagramPlanOfBlock(spec)
  const stepOf = modelDiagramSpecStepBlock(spec)
  return plan.stops.map((s) => ({ id: s.id, opId: s.opId, part: s.part, specStep: stepOf(s) }))
}


/**
 * Lay a model out. `values` may be null: the structure is then drawn with flat
 * tiles and no arithmetic. The same spec, values and state always give the
 * same scene.
 */
export function layoutModelDiagramBlock(spec: ModelSpec, values: ModelValues | null, state: ModelDiagramLayoutStateBlock): ModelDiagramSceneBlock {
  const scene = layoutShifted(spec, values, state)
  // a model built from other models: each one it uses is drawn as a box that opens
  const parts = (spec as ModelSpec & { parts?: ModelDiagramPartBlock[] }).parts
  return parts?.length ? drawModelDiagramPartsBlock(scene, parts, state.light?.steps ?? state.focus) : scene
}

function layoutShifted(spec: ModelSpec, values: ModelValues | null, state: ModelDiagramLayoutStateBlock): ModelDiagramSceneBlock {
  const first = layoutOnce(spec, values, state)
  const stop = state.focus ? first.stops.find((s) => s.id === state.focus) : undefined
  if (!stop) return first
  // The step in focus has opened up (its numbers, its table of weights, its sum). A bar it neither reads nor writes
  // that now sits inside its view steps back, down or up, until it is clear; with nothing in focus it is back in its place.
  const f = stop.frame, mine = new Set(stop.bars), planned = modelDiagramPlanOfBlock(spec).bars
  const near = first.grids.filter((g) => planned.has(g.key) && !mine.has(g.key) && Math.abs(g.cx - f.cx) < f.hw + g.w / 2)
  let down = 0, up = 0
  for (const g of near) {
    if (g.cy < f.cy) down = Math.max(down, g.cy + g.h / 2 + 0.8 - (f.cy - f.hh))
    else up = Math.max(up, f.cy + f.hh - (g.cy - g.h / 2 - 0.8))
  }
  if (down <= 0.05 && up <= 0.05) return first
  const shift = new Map<string, number>()
  for (const g of near) { const d = g.cy < f.cy ? -Math.max(0, down) : Math.max(0, up); if (d) shift.set(g.key, d) }
  return shift.size ? layoutOnce(spec, values, state, shift) : first
}

/** The plan with some bars moved up or down, and the steps that make them. */
function shiftedPlan(plan: ModelDiagramPlanBlock, shift: Map<string, number>): ModelDiagramPlanBlock {
  return {
    ...plan,
    bars: new Map([...plan.bars].map(([k, b]) => [k, shift.has(k) ? { ...b, y: b.y + shift.get(k)! } : b])),
    stops: plan.stops.map((s) => (shift.has(s.key) ? { ...s, uy: s.uy + shift.get(s.key)! } : s)),
  }
}

function layoutOnce(spec: ModelSpec, values: ModelValues | null, state: ModelDiagramLayoutStateBlock, shift?: Map<string, number>): ModelDiagramSceneBlock {
  const planned = modelDiagramPlanOfBlock(spec), plan = shift ? shiftedPlan(planned, shift) : planned
  const readings = readModelDiagramNumbersBlock(spec, plan, values, state)
  const steps = modelDiagramWorkingsBlock(spec, plan, readings, state)
  const focus = state.focus && steps.has(state.focus) ? state.focus : null
  const scene: ModelDiagramSceneBlock = {
    stops: [], strip: plan.strip, all: { cx: 0, cy: 0, hw: 1, hh: 1 }, grids: [], slabs: [], rods: [], lines: [], sprites: [], dots: [],
    labels: [], what: [], weights: [], at: null, tokens: readings.tokens.slice(0, readings.rowCount), batch: readings.batch, passes: readings.passes, legend: plan.legend, dense: plan.stops.length > 24,
    heads: focus ? readings.headPicker(steps.get(focus)!.s) : null, examples: readings.examples, open: null,
  }
  const d: ModelDiagramDrawingBlock = { spec, plan, state, readings, steps, focus, scene, pen: modelDiagramPenBlock(scene) }

  // Labels and shapes are drawn in the order they are added here; the renderer and the label rules depend on it.
  const bars = drawModelDiagramBarsBlock(d)
  drawModelDiagramUnitsBlock(d, bars)
  drawModelDiagramRoutesBlock(d, bars)

  const stepOf = modelDiagramSpecStepBlock(spec)
  plan.stops.forEach((s, n) => {
    const st = steps.get(s.id)!
    if (focus === s.id && st.EL.kind === 'linear' && st.shown.length > 1) growModelDiagramDockBlock(st, bars)
    scene.stops.push({ id: s.id, n: n + 1, specStep: stepOf(s), part: s.part, opId: s.opId, group: s.group, chip: s.chip, frame: modelDiagramFrameOfBlock(st, bars), detail: st.lines, ...(state.light && st.bend ? { bend: st.bend } : {}), out: st.out, bars: st.inKeys.concat([s.key]) })
  })
  scene.all = frameOfAll(scene, Boolean(plan.embed)) ?? scene.all
  scene.open = modelDiagramOpenCardBlock(d)
  if (focus) writeModelDiagramStepCardsBlock(d, focus)
  else writeModelDiagramCardsBlock(d)
  return scene
}

/** Where the camera looks for the whole model; null when nothing is drawn. */
function frameOfAll(scene: ModelDiagramSceneBlock, embed: boolean): ModelDiagramFrameBlock | null {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  const see = (x: number, y: number) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  for (const g of scene.grids) { see(g.cx - g.w / 2 - 1.6, g.cy - g.h / 2 - 2.2); see(g.cx + g.w / 2 + 1.6, g.cy + g.h / 2 + 1.9) }
  for (const r of scene.rods) { see(r.a[0], r.a[1]); see(r.b[0], r.b[1]) }
  for (const l of scene.labels) if (l.tag === '*') see(l.p[0], l.p[1] + (l.cls.startsWith('grpl') ? 1.2 : 0))
  if (embed) see(-23.5, 0)
  return Number.isFinite(x0) ? { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, hw: (x1 - x0) / 2 + 1, hh: (y1 - y0) / 2 + 1 } : null
}
