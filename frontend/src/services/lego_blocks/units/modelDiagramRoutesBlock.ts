// What joins the steps of a model drawing over a distance: the repeated blocks as ghosts, the stream carried
// down to a new row, a second tower's rows brought across, rows kept for later, and the way back to the start.
// Also the names over each region. Pure.
import type { ModelDiagramBarsBlock } from './modelDiagramBarsBlock'
import { modelKeptRoutePathBlock } from './modelDiagramMixStepsBlock'
import { modelDiagramCountBlock as fmtN } from './modelDiagramNumbersBlock'
import type { ModelDiagramDrawingBlock } from './modelDiagramPenBlock'
import { growModelDiagramRoomBlock } from './modelDiagramRoomBlock'
import type { ModelDiagramVec3Block } from './modelDiagramSceneBlock'

type V3 = ModelDiagramVec3Block

export function drawModelDiagramRoutesBlock(d: ModelDiagramDrawingBlock, bars: ModelDiagramBarsBlock) {
  const { plan, steps, scene, state, pen: { lab, path, thin, wire } } = d
  for (const g of plan.ghosts) {
    for (const x of g.xs) wire([x, g.y, 0.2], 3, 5, 1.5, 'muted', 0.55)
    lab('*', 'grpl', g.xs[1], g.y + 5.0, 0.2, [['', `${g.more} more ${g.more === 1 ? g.what.replace(/s$/, '') : g.what}`], ['sm', 'same steps, different weights']])
  }
  for (const c of plan.carries) {
    const to = bars.get(c.to)!
    const pts: V3[] = [[c.from[0], c.from[1], 0.4], [c.from[0] + 3, c.from[1], 0.4], [c.from[0] + 3, c.midY, 0.4], [c.left, c.midY, 0.4], [c.left, to.cy, 0.4], [to.cx - to.w / 2 - 0.2, to.cy, 0.4]]
    path(pts, 'neuron')
    lab('*', 'pu', (c.from[0] + 3 + c.left) / 2, c.midY + 0.9, 0.4, [['', c.label]])
  }
  for (const r of plan.routes) {
    const from = bars.get(r.fromKey), st = steps.get(r.stop)
    if (!from || !st) continue
    const top = st.s.uy + 11.2, ux = st.s.ux + 0.75
    const pts: V3[] = [[from.cx + from.w / 2 + 0.2, from.cy, 0.4], [r.viaX, from.cy, 0.4], [r.viaX, top, 0.4], [ux, top, 0.4], [ux, st.s.uy + 0.75, 0.4]]
    path(pts, 'bar')
    lab('*', 'or', (r.viaX + ux) / 2, top + 0.9, 0.4, [['', 'the picture’s rows go in among the words']], { mode: 'slide', rank: 120 })
  }
  for (const r of plan.kept) {
    const way = modelKeptRoutePathBlock(r, (k) => bars.get(k), (id) => steps.get(id)?.s)
    if (!way) continue
    path(way.points, 'bar')
    lab('*', 'or', ...way.label, [['', r.say]], { mode: 'slide', rank: 120 })
  }
  for (const c of plan.cubes) {
    const n = Math.max(2, Math.min(8, Math.round(Math.log2((c.dims[0] ?? 4) + 1))))
    for (let k = n - 1; k >= 0; k--) scene.slabs.push({ c: [c.x, c.y, -0.07 - k * 0.42], w: 2.6, h: 2.6, d: 0.14, color: 'slab', opacity: k ? 0.5 : 1, edge: 'neuron', edgeOpacity: k ? 0.55 : 1 })
    lab('*', 'pu', c.x, c.y + 2.2, 0, [['', `the memory: ${c.dims.map(fmtN).join(' x ')}`], ['', 'the same size at every token']])
    thin([c.x, c.y - 1.3, 0.1], [c.x + 0.75, c.y - 1.3 - 2.0, 0.4], 'neuron', 0.7)
    const cs = steps.get(c.stop)
    if (cs) growModelDiagramRoomBlock(cs, c.x - 2.2, c.x + 2.2, c.y - 1.6, c.y + 3.4)
  }
  for (const g of plan.groupLabels) lab('*', 'grpl', g.x, g.y, g.z, g.parts, g.region ? { mode: 'slide', rank: 170 } : {})
  const first = plan.stops[0] ? plan.bars.get(plan.stops[0].key) : undefined
  if (first && d.readings.batch > 1) lab('*', 'or', first.x - 3.6, first.y + 3.6, -1.5, [['', 'B: the rest'], ['', 'of the batch']], { mode: 'slide' })
  if (state.feedback !== false) drawFeedback(d, bars)
}

/** The most likely word goes back in at the start, and the whole network runs again. */
function drawFeedback({ plan, steps, readings: { nextWord, rowCount: T }, pen: { lab, path } }: ModelDiagramDrawingBlock, bars: ModelDiagramBarsBlock) {
  if (!plan.feedback || !plan.embed) return
  const fx0 = plan.embed.x
  const pb = bars.get(plan.feedback)!, ey = steps.get(plan.embed.stop)!.s.uy, ny = ey - (T * 0.42) / 2 - 0.45, by = pb.cy - 8.5
  const lp: V3[] = [[pb.cx, pb.cy - pb.h / 2 - 0.35, 0.2], [pb.cx, by, 0.2], [fx0 - 22.5, by, 0.2], [fx0 - 22.5, ny, 0.2], [fx0 - 18.9, ny, 0.2]]
  path(lp, 'ex')
  lab('*', 'ex', (pb.cx + fx0 - 22.5) / 2 - 1.75, by + 1.0, 0.2, [['', 'the most likely word is added to the end of the words, and the whole network runs again']])
  if (nextWord) {
    const stop = nextWord === '<end>' || nextWord === '<|endoftext|>'
    lab(`step:${plan.embed.stop}`, 'ex', fx0 - 17.2, ny, 0, [['', stop ? 'next: stop' : `next: ${nextWord}`]])
    lab(`step:${plan.stops[plan.stops.length - 1].id}`, 'ex', pb.cx, pb.cy - pb.h / 2 - 1.1, 0.2, [['', stop ? 'the network chooses to stop' : `the network writes “${nextWord}”`]])
  }
}
