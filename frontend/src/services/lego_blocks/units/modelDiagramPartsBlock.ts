// A model used inside another is drawn as a glass box that opens: closed, a part keeps its machinery and loses
// its words, under one name; with a step inside it in focus, it is open and its steps are named as in any model.
import type { ModelDiagramLabelBlock, ModelDiagramSceneBlock, ModelDiagramSlabBlock, ModelDiagramVec3Block } from './modelDiagramSceneBlock'

/** One model used inside another: its name, and the ids of the ops it became when the use was expanded. */
export interface ModelDiagramPartBlock { id: string; model: string; name?: string; repeat?: number; ops: string[] }

/** The glass box a closed part is drawn as. A click on it goes to `stop`. */
export function modelDiagramPartBoxBlock(c: ModelDiagramVec3Block, w: number, h: number, stop: string, d = 3.2): ModelDiagramSlabBlock {
  return { c, w, h, d, color: 'tile', opacity: 0.3, edge: 'neuron', edgeOpacity: 1, pick: { stop } }
}

/**
 * Draw every part of a laid-out scene as a box around what it holds. A part is open when the step in
 * focus is one of its own; otherwise it is closed: boxed, named, and its steps' words left out. A part
 * with nothing drawn (none of its ops has a stop) is skipped and named in the result's `what` notes,
 * never drawn empty.
 */
export function drawModelDiagramPartsBlock(scene: ModelDiagramSceneBlock, parts: ModelDiagramPartBlock[], focus: string | string[] | null): ModelDiagramSceneBlock {
  const out: ModelDiagramSceneBlock = { ...scene, slabs: [...scene.slabs], labels: [...scene.labels], what: [...scene.what] }
  const hidden = new Set<string>(), closed: { x0: number; x1: number; y0: number; y1: number }[] = []
  // rows of a drawing stand well apart; two things nearer than this in height are in the same row
  const ROW_GAP = 6
  for (const part of parts) {
    const ops = new Set(part.ops), stops = scene.stops.filter((s) => ops.has(s.opId)), ids = new Set(stops.map((s) => s.id))
    if (!stops.length) { out.what.push({ t: 'note', text: `The part \u201C${part.name ?? part.model}\u201D has no step of its own in this drawing, so no box is drawn for it.` }); continue }
    // what the part holds, as rectangles: its units and its grids
    const held: { x: number; y: number; hw: number; hh: number }[] = []
    for (const sp of scene.sprites) if (ids.has(sp.stop)) held.push({ x: sp.p[0], y: sp.p[1], hw: 1.4, hh: 1.4 })
    for (const g of scene.grids) if (g.pick && ids.has(g.pick.stop)) held.push({ x: g.cx, y: g.cy, hw: g.w / 2, hh: g.h / 2 })
    if (!held.length) for (const s of stops) held.push({ x: s.frame.cx, y: s.frame.cy, hw: s.frame.hw * 0.5, hh: s.frame.hh * 0.5 })
    // A part can run over several rows of the drawing, and one rectangle round all of them would take in
    // steps that are not its own. So it is boxed row by row: things whose heights overlap, or nearly, are one row.
    held.sort((a, b) => b.y + b.hh - (a.y + a.hh))
    const rows: { x0: number; x1: number; y0: number; y1: number }[] = []
    for (const h of held) {
      const row = rows[rows.length - 1]
      if (row && h.y + h.hh > row.y0 - ROW_GAP) { row.x0 = Math.min(row.x0, h.x - h.hw); row.x1 = Math.max(row.x1, h.x + h.hw); row.y0 = Math.min(row.y0, h.y - h.hh); row.y1 = Math.max(row.y1, h.y + h.hh) }
      else rows.push({ x0: h.x - h.hw, x1: h.x + h.hw, y0: h.y - h.hh, y1: h.y + h.hh })
    }
    const open = [focus ?? []].flat().some((id) => ids.has(id)), pad = 2.2
    const title = `${part.name ?? part.model}${(part.repeat ?? 1) > 1 ? `, ${part.repeat} times` : ''}`
    for (const r of rows) {
      const x0 = r.x0 - pad, x1 = r.x1 + pad, y0 = r.y0 - pad, y1 = r.y1 + pad
      if (open) {
        // open: only the outline stays, so the part's edge is still seen
        for (const [a, b] of [[[x0, y0], [x1, y0]], [[x1, y0], [x1, y1]], [[x1, y1], [x0, y1]], [[x0, y1], [x0, y0]]] as [number[], number[]][])
          out.lines = [...out.lines, { a: [a[0], a[1], 0], b: [b[0], b[1], 0], color: 'neuron', opacity: 0.6 }]
      } else {
        out.slabs.push(modelDiagramPartBoxBlock([(x0 + x1) / 2, (y0 + y1) / 2, 0.2], x1 - x0, y1 - y0, stops[0].id))
        closed.push({ x0, x1, y0, y1 })
      }
    }
    const top = rows[0], last = rows[rows.length - 1]
    if (!open) {
      for (const id of ids) hidden.add(id)
      out.labels.push({ p: [(last.x0 + last.x1) / 2, last.y0 - pad - 1.2, 0.2], cls: 'pu', parts: [['', 'Click the box to open it']], tag: '*', rank: 96, mode: 'slide' })
    }
    out.labels.push({ p: [(top.x0 + top.x1) / 2, top.y1 + pad + 1.0, 0.4], cls: 'ttl big', parts: [['', title]], tag: '*', stop: stops[0].id, rank: 190, mode: 'slide', anchor: 'bottom' })
  }
  // a closed part's own words: the titles of its steps, and what shows only when one of them is in focus
  // and any caption that sits inside a closed box (a region's name, a note on the stream); the sizes under the bars stay
  const inBox = (l: ModelDiagramLabelBlock) => closed.some((r) => l.p[0] > r.x0 && l.p[0] < r.x1 && l.p[1] > r.y0 && l.p[1] < r.y1)
  if (hidden.size) out.labels = out.labels.filter((l) => l.cls.includes('big') || (!(l.stop && hidden.has(l.stop)) && !(l.tag.startsWith('step:') && hidden.has(l.tag.slice(5))) && !(inBox(l) && !l.cls.startsWith('ruler') && l.parts[0]?.[1] !== 'Click the box to open it')))
  return out
}
