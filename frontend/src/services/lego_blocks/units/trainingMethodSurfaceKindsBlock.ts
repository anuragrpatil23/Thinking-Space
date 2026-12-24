// The two parts of a training method that are drawn as surfaces, each as one registry entry: the loss at one
// position as two scores move (exact, worked out here), and the loss the run measured over a slice of all
// the weights, with the path training took. Each draws about its own middle from the run it is handed. Pure.
import type { MethodPartBlock } from './methodDiagramFormatBlock'
import { modelDiagramSignedBlock } from './modelDiagramNumbersBlock'
import type { ModelDiagramCardItemBlock, ModelDiagramVec3Block } from './modelDiagramSceneBlock'
import { MODEL_DIAGRAM_SURFACE_RAMP_BLOCK, modelDiagramSurfaceAxesBlock, modelDiagramSurfacePointBlock, type ModelDiagramSurfaceBlock } from './modelDiagramSurfaceBlock'
import { methodNumberBlock, type MethodPartContextBlock, type MethodPartKindBlock, type MethodPartSizingBlock } from './methodDiagramPartsBlock'
import { trainingMethodPenBlock, trainingReadsOnlyBlock } from './trainingMethodPenBlock'
import { TRAINING_BOWL_REACH_BLOCK, TRAINING_BOWL_SIDE_BLOCK, trainingBowlLossBlock, trainingBowlSharesBlock } from './trainingMethodSourceBlock'
import { formatStepBlock } from './trainingPictureMathBlock'

type V3 = ModelDiagramVec3Block
type Card = ModelDiagramCardItemBlock[]
type Ground = Pick<ModelDiagramSurfaceBlock, 'c' | 'w' | 'd' | 'tilt' | 'turn'>

/** What a surface takes up in the drawing's plane: its ground's corners, and the same at height `h`. */
function reach(g: Ground, h: number) {
  const pts = [0, h].flatMap((z) => [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => modelDiagramSurfacePointBlock(g, a, b, z)))
  return { x0: Math.min(...pts.map((q) => q[0])), x1: Math.max(...pts.map((q) => q[0])), y0: Math.min(...pts.map((q) => q[1])), y1: Math.max(...pts.map((q) => q[1])) }
}
/** A surface's footprint with the room its words take, and where its ground's middle is from the footprint's. */
function foot(side: number, top: number) {
  const r = reach({ c: [0, 0, 4], w: side, d: side }, top)
  const x0 = r.x0 - 4.5, x1 = r.x1 + 9, y0 = r.y0 - 5.2, y1 = r.y1 + 1.6
  return { w: x1 - x0, h: y1 - y0, dx: -(x0 + x1) / 2, dy: -(y0 + y1) / 2 }
}
function outlineGround(c: MethodPartContextBlock, g: Ground): void {
  for (const [a, b, d, e] of [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0]]) c.scene.lines.push({ a: modelDiagramSurfacePointBlock(g, a, b), b: modelDiagramSurfacePointBlock(g, d, e), color: 'muted', opacity: 0.7 })
}

// ---------------------------------------------------------------- the loss as two scores move

const BOWL = 13, BOWL_TOP = 6.5
/** How this one position's loss changes as two scores move, every other score held still. A click on the sheet is kept under the part's own id. */
function drawBowl(part: MethodPartBlock, cx: number, cy: number, c: MethodPartContextBlock): void {
  const { focus, snapshot, nameOf, sel } = c.run!, { scene } = c, { tag, lab, rod, thin } = trainingMethodPenBlock(c), id = c.stop
  const R = TRAINING_BOWL_REACH_BLOCK, N = TRAINING_BOWL_SIDE_BLOCK, TOP = BOWL_TOP, f = foot(BOWL, TOP)
  const G: Ground = { c: [cx + f.dx, cy + f.dy, 4], w: BOWL, d: BOWL }, r = reach(G, TOP)
  const bowl = focus ? trainingBowlSharesBlock(focus) : null
  if (!focus || !bowl) { lab(tag, 'or', G.c[0], G.c[1], 4, [['', snapshot ? 'no shares are saved for this piece, so there is no surface to draw' : 'loading this training step']]); return }
  const at = (i: number) => -R + (2 * R * i) / (N - 1)
  const L = (p: number, q: number) => trainingBowlLossBlock(bowl.pr, bowl.pw, p, q)
  const losses: number[] = []
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) losses.push(L(at(i), at(j)))
  // the height scale is this step's own: the lowest loss on the square stands on the ground and the highest
  // reaches the top, so the shape can be read at every training step. Both losses are written on the axis.
  const lo = Math.min(...losses), hi = Math.max(...losses), unit = TOP / Math.max(1e-9, hi - lo)
  const tall = (loss: number) => (loss - lo) * unit
  ;(scene.surfaces ??= []).push({ key: part.id, ...G, nx: N, ny: N, heights: losses.map(tall), colors: { stops: MODEL_DIAGRAM_SURFACE_RAMP_BLOCK, from: 0, to: TOP }, opacity: 0.94, mesh: true, every: 4, pick: { stop: id, sel: { key: part.id } } })
  outlineGround(c, G)
  const on = (p: number, q: number, lift = 0): V3 => modelDiagramSurfacePointBlock(G, (p + R) / (2 * R), (q + R) / (2 * R), tall(L(p, q)) + lift)
  // where the model is now: the middle of the ground, no score moved
  const now = on(0, 0)
  scene.dots.push({ p: now, r: 0.3, color: 'neuron' })
  thin(modelDiagramSurfacePointBlock(G, 0.5, 0.5, 0), now, 'neuron', 0.8)
  lab(tag, 'pill', now[0] - 3.6, now[1] + 0.9, now[2], [['', `now: loss ${methodNumberBlock(L(0, 0))}`]], { mode: 'nudge' })
  // downhill: against the two slopes, which are the right piece's share minus 1 and the wrong piece's share
  const saved = focus.scoreSlopes && !focus.partial ? focus.scoreSlopes : null
  const ga = saved ? saved[focus.right] : bowl.pr - 1, gb = saved ? saved[bowl.wrong] : bowl.pw, size = Math.hypot(ga, gb)
  if (size > 1e-9) {
    const REACH = 1.5, STEPS = 8, { up } = modelDiagramSurfaceAxesBlock(G)
    const path = Array.from({ length: STEPS + 1 }, (_, k) => on((-ga / size) * REACH * (k / STEPS), (-gb / size) * REACH * (k / STEPS), 0.06))
    for (let k = 0; k < STEPS; k++) rod(path[k], path[k + 1], 0.07, 'ex')
    const tip = path[STEPS], back = path[STEPS - 1], d: V3 = [tip[0] - back[0], tip[1] - back[1], tip[2] - back[2]], dl = Math.hypot(...d) || 1
    const along: V3 = [d[0] / dl, d[1] / dl, d[2] / dl], side: V3 = [along[1] * up[2] - along[2] * up[1], along[2] * up[0] - along[0] * up[2], along[0] * up[1] - along[1] * up[0]]
    for (const sgn of [1, -1]) rod(tip, [tip[0] - along[0] * 0.5 + sgn * side[0] * 0.26, tip[1] - along[1] * 0.5 + sgn * side[1] * 0.26, tip[2] - along[2] * 0.5 + sgn * side[2] * 0.26], 0.07, 'ex')
    lab(tag, 'ex', tip[0] + 0.4, tip[1] - 0.8, tip[2], [['', `downhill: against the slopes (${modelDiagramSignedBlock(ga)} and ${modelDiagramSignedBlock(gb)})`]], { mode: 'nudge' })
  }
  // a place clicked on the sheet: the two scores there, and the loss
  const clicked = sel[part.id]
  if (clicked !== undefined && clicked >= 0 && clicked < N * N) {
    const i = clicked % N, j = Math.floor(clicked / N), q = on(at(i), at(j))
    scene.dots.push({ p: q, r: 0.2, color: 'fg' })
    lab(tag, 'pill', q[0], q[1] + 0.8, q[2], [['', `here: right ${modelDiagramSignedBlock(at(i))}, wrong ${modelDiagramSignedBlock(at(j))}, loss ${methodNumberBlock(losses[clicked])}`]], { mode: 'nudge' })
  }
  // the three axes, in plain words. The numbers sit inside each edge, never at a corner two edges share
  const fa = modelDiagramSurfacePointBlock(G, 0.5, -0.32), fb = modelDiagramSurfacePointBlock(G, 1.5, 0.3)
  lab(tag, '', fa[0], fa[1], fa[2], [['nm', 'the right piece’s score'], ['', `“${nameOf(focus.right)}”: lower on the left, higher on the right`]])
  lab(tag, '', fb[0], fb[1], fb[2], [['nm', 'the strongest wrong piece’s score'], ['', `“${nameOf(bowl.wrong)}”: higher toward the back`]])
  for (const t of [-2, 0, 2]) {
    const word = t === 0 ? '0' : modelDiagramSignedBlock(t).replace(/\.00$/, '')
    const pa = modelDiagramSurfacePointBlock(G, (t + R) / (2 * R), -0.08), pb = modelDiagramSurfacePointBlock(G, 1.08, (t + R) / (2 * R))
    lab(tag, 'ruler', pa[0], pa[1], pa[2], [['', word]]); lab(tag, 'ruler', pb[0], pb[1], pb[2], [['', word]])
  }
  const z0 = modelDiagramSurfacePointBlock(G, 0, 1, 0), z1 = modelDiagramSurfacePointBlock(G, 0, 1, TOP)
  rod(z0, z1, 0.05, 'muted')
  lab(tag, 'ruler', z0[0] - 1.6, z0[1], z0[2], [['', `loss ${methodNumberBlock(lo)}`]]); lab(tag, 'ruler', z1[0] - 1.6, z1[1], z1[2], [['', `loss ${methodNumberBlock(hi)}`]])
  lab(tag, '', (r.x0 + r.x1) / 2, r.y0 - 3.4, 4, [
    ['nm', 'The loss, as two scores move'],
    ['', 'exact for this piece: every other score is held still. The dot is where the model is now'],
    ['', `the height scale is this step’s own: from the lowest loss on this square (${methodNumberBlock(lo)}) to the highest (${methodNumberBlock(hi)})`],
    ...(focus.partial ? [['', 'only some shares were saved for a piece you picked: the strongest wrong piece is the largest saved one'] as [string, string]] : []),
  ])
}
function cardBowl(_: MethodPartBlock, c: MethodPartContextBlock): Card {
  const r = c.run!
  return [
    ...(r.guessedRight !== null ? [{ t: 'sizes' as const, lines: [`now: loss ${methodNumberBlock(-Math.log(Math.max(r.guessedRight, 1e-12)))} at ${r.stepWords}`] }] : []),
    { t: 'note', text: 'The sheet is exact for this one piece. Training moves every weight at once, for every piece of the batch, so the model does not simply slide down this sheet.' },
  ]
}

// ---------------------------------------------------------------- the loss the run measured, and the path training took

const LAND = 12, LAND_TOP = 6
function drawLandscape(part: MethodPartBlock, cx: number, cy: number, c: MethodPartContextBlock): void {
  const { snapshot } = c.run!, land = c.run!.landscape!, { scene } = c, { tag, lab, rod } = trainingMethodPenBlock(c), id = c.stop
  const na = land.a.length, nb = land.b.length, HT = LAND_TOP, f = foot(LAND, HT)
  const G2: Ground = { c: [cx + f.dx, cy + f.dy, 4], w: LAND, d: LAND }
  const fa = (v: number) => (v - land.a[0]) / (land.a[na - 1] - land.a[0]), fb = (v: number) => (v - land.b[0]) / (land.b[nb - 1] - land.b[0])
  const inside = land.path.filter((q) => fa(q.a) >= 0 && fa(q.a) <= 1 && fb(q.b) >= 0 && fb(q.b) <= 1)
  // its own height scale too: from the lowest loss measured on the slice to the highest
  const all = [...land.loss.flat(), ...inside.map((q) => q.loss_on_slice)], lo = Math.min(...all), hi = Math.max(...all), unit = HT / Math.max(1e-9, hi - lo)
  const heights: number[] = []
  for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) heights.push((land.loss[i][j] - lo) * unit)
  ;(scene.surfaces ??= []).push({ key: part.id, ...G2, nx: na, ny: nb, us: land.a.map(fa), vs: land.b.map(fb), heights, colors: { stops: MODEL_DIAGRAM_SURFACE_RAMP_BLOCK, from: 0, to: HT }, opacity: 0.94, mesh: true, pick: { stop: id } })
  outlineGround(c, G2)
  // the path: each saved snapshot where its shadow falls on the slice, at the loss measured there
  const spot = (q: (typeof inside)[number], lift = 0.05): V3 => modelDiagramSurfacePointBlock(G2, fa(q.a), fb(q.b), (q.loss_on_slice - lo) * unit + lift)
  for (let k = 0; k + 1 < inside.length; k++) rod(spot(inside[k]), spot(inside[k + 1]), 0.06, 'fg')
  for (const q of inside) scene.dots.push({ p: spot(q), r: 0.12, color: 'fg' })
  // where the two directions start from: the final weights, marked on the ground
  if (fa(0) >= 0 && fa(0) <= 1 && fb(0) >= 0 && fb(0) <= 1) {
    const o = modelDiagramSurfacePointBlock(G2, fa(0), fb(0))
    scene.dots.push({ p: o, r: 0.14, color: 'bar' })
    lab(tag, 'or', o[0], o[1] - 0.6, o[2], [['', 'under here: the final weights']], { mode: 'nudge' })
  }
  const here = snapshot ? land.path.find((q) => q.step === snapshot.step) ?? null : null
  const r2 = reach(G2, HT)
  if (here && inside.includes(here)) {
    const q = spot(here)
    scene.dots.push({ p: q, r: 0.32, color: 'neuron' })
    lab(tag, 'pill', q[0], q[1] + 0.9, q[2], [['', `step ${formatStepBlock(here.step)}: loss ${methodNumberBlock(here.loss_on_slice)} on the slice, ${methodNumberBlock(here.loss)} in full`]], { mode: 'nudge' })
  } else if (snapshot) lab(tag, 'or', (r2.x0 + r2.x1) / 2, r2.y1 + 0.6, 4, [['', here ? 'this training step falls outside the slice drawn' : 'this training step has no saved place on the path']])
  const pa = modelDiagramSurfacePointBlock(G2, 0.5, -0.24), pb = modelDiagramSurfacePointBlock(G2, 1.42, 0.3)
  lab(tag, '', pa[0], pa[1], pa[2], [['nm', 'the first direction'], ['', `${Math.round(land.directions_share[0] * 100)}% of the path’s movement`]])
  lab(tag, '', pb[0], pb[1], pb[2], [['nm', 'the second direction'], ['', `${Math.round(land.directions_share[1] * 100)}% of it`]])
  const z0 = modelDiagramSurfacePointBlock(G2, 0, 1, 0), z1 = modelDiagramSurfacePointBlock(G2, 0, 1, HT)
  rod(z0, z1, 0.05, 'muted')
  lab(tag, 'ruler', z0[0] - 1.6, z0[1], z0[2], [['', `loss ${methodNumberBlock(lo)}`]]); lab(tag, 'ruler', z1[0] - 1.6, z1[1], z1[2], [['', `loss ${methodNumberBlock(hi)}`]])
  lab(tag, '', (r2.x0 + r2.x1) / 2, r2.y0 - 3.4, 4, [
    ['nm', 'The loss landscape, and the path training took'],
    ['', `measured on the saved batch, over a slice of all the weights. The two directions hold ${Math.round(land.share_of_path_held * 100)}% of the path`],
    ['', 'a point of the path is its shadow on the slice: off the slice its true loss differs. The height scale is its own'],
    ...(inside.length < land.path.length ? [['', `${land.path.length - inside.length} of the ${land.path.length} saved steps fall outside the slice and are not drawn`] as [string, string]] : []),
  ])
}

const only = trainingReadsOnlyBlock
export const TRAINING_SURFACE_KINDS_BLOCK = {
  surface: {
    gives: () => 'nothing', reads: (_, gives, said) => (only(gives, ['words']) ? null : `a loss surface is the surface of one mark; ${said}`),
    size: (_: MethodPartBlock, c: MethodPartSizingBlock) => { if (!c.run) return null; const f = foot(BOWL, BOWL_TOP); return { w: f.w, h: f.h } }, draw: drawBowl, card: cardBowl,
  },
  landscape: {
    gives: () => 'nothing', reads: (_, gives, said) => (!gives.length || only(gives, ['words']) ? null : `a measured landscape reads nothing, or the mark it is the loss of; ${said}`),
    size: (_: MethodPartBlock, c: MethodPartSizingBlock) => { const land = c.run?.landscape; if (!land || land.a.length < 2 || land.b.length < 2) return null; const f = foot(LAND, LAND_TOP); return { w: f.w, h: f.h } },
    draw: drawLandscape, card: () => [], joined: () => [],
  },
} satisfies Record<string, MethodPartKindBlock>
