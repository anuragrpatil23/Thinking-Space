// The tables of tiles in a model drawing: a bar for each thing the model makes, with its ruler, its name and
// its rows' names, and a layer's table of weights. A tile's height is its number; its colour says whether the
// step in focus uses it. Pure.
import { modelDiagramCountBlock as fmtN } from './modelDiagramNumbersBlock'
import type { ModelDiagramDrawingBlock } from './modelDiagramPenBlock'
import type { ModelDiagramBarPlanBlock } from './modelDiagramPlanBlock'
import type { ModelDiagramGridBlock, ModelDiagramVec3Block } from './modelDiagramSceneBlock'

type V3 = ModelDiagramVec3Block
/** A drawn bar, with the top of each of its tiles. */
export interface ModelDiagramBarBlock extends ModelDiagramGridBlock { tiles: V3[][] }
export interface ModelDiagramBarsBlock {
  get: (key: string) => ModelDiagramBarBlock | undefined
  /** Just over the top of one tile, where a line to it ends. */
  tilePt: (key: string, row: number, col: number) => V3
}

/** Which tiles of each bar the steps at work read: 2 for a tile whose number is shown, 1 for one that only goes into the sum. */
function tilesUsed({ steps, readings: { barRows }, state: { light }, focus }: ModelDiagramDrawingBlock): Map<string, Map<string, number>> {
  const used = new Map<string, Map<string, number>>()
  const mark = (k: string, id: string, v: number) => {
    let m = used.get(k); if (!m) { m = new Map(); used.set(k, m) }
    if (v === 2 || !m.get(id)) m.set(id, v)
  }
  for (const st of steps.values()) {
    if (light ? !light.reads.includes(st.s.id) : focus && st.s.id !== focus) continue
    for (const x of st.EL.terms) for (const p of x.parts) if (p.type === 'act') mark(p.k, `${p.t},${p.i}`, st.shown.includes(x) ? 2 : 1)
    if (st.EL.via) mark(st.EL.via.k, `${st.EL.via.t},${st.EL.via.i}`, 2)
    if (st.EL.kind === 'norm' && st.EL.rowKey && barRows.has(st.EL.rowKey)) {
      const n = barRows.get(st.EL.rowKey)!.rows[0].length
      for (let c = 0; c < n; c++) mark(st.EL.rowKey, `${st.t},${c}`, 1)
    }
  }
  return used
}

export function drawModelDiagramBarsBlock(d: ModelDiagramDrawingBlock): ModelDiagramBarsBlock {
  const { spec, plan, state, steps, focus, scene, pen: { lab, rod, thin, wire } } = d
  const { barRows, batch, columnNames, head, headCols, isPic, promptLen, rowName, showNew } = d.readings
  const light = state.light, used = tilesUsed(d)
  const bars = new Map<string, ModelDiagramBarBlock>()
  const makeBar = (b: ModelDiagramBarPlanBlock, selRow: number, selC: number, stopId: string | null) => {
    const R = barRows.get(b.key)!, rows = R.rows, nR = rows.length, nC = rows[0].length, kind = R.kind
    const p = nC > 8 && kind === 'act' ? Math.min(0.3, 4.7 / nR) : Math.min(0.5, 4.7 / nR, 4.6 / nC)
    const g: ModelDiagramBarBlock = { key: b.key, cx: b.x, cy: b.y, p, nR, nC, w: nC * p, h: nR * p, heights: [], colors: [], pick: stopId ? { stop: stopId } : null, tiles: [] }
    let max = 1e-9, lo = Infinity, hi = -Infinity
    for (const row of rows) for (const v of row) { if (!Number.isFinite(v)) continue; if (Math.abs(v) > max) max = Math.abs(v); if (v < lo) lo = v; if (v > hi) hi = v }
    const nh = Math.min(b.heads ?? 0, 16)
    if (nh > 1) for (let k = nh - 1; k >= 0; k--) scene.slabs.push({ c: [b.x + k * 0.07, b.y + k * 0.07, -0.07 - k * 0.3], w: g.w + 0.2, h: g.h + 0.2, d: 0.14, color: 'slab', opacity: k ? 0.5 : 1, edge: 'bar', edgeOpacity: k ? 0.55 : 1 })
    else [-1.5, -0.78, -0.07].forEach((z, n) => scene.slabs.push({ c: [b.x, b.y, z], w: g.w + 0.2, h: g.h + 0.2, d: 0.14, color: 'slab', opacity: n < 2 ? 0.5 : 1, edge: 'bar', edgeOpacity: n < 2 ? 0.55 : 1 }))
    const hk = Math.min(1.1, p * 2.4), act = used.get(b.key)
    const picRows = b.cells ? [] : rows.map((_, r) => isPic(b.slice, r))
    for (let r = 0; r < nR; r++) {
      g.tiles.push([])
      for (let c = 0; c < nC; c++) {
        const v = rows[r][c], masked = v === -Infinity, flat = Number.isNaN(v)
        const hh = masked ? 0.03 : flat ? 0.08 * hk : kind === 'score' ? (0.08 + (v - lo) / (hi - lo || 1)) * hk : kind === 'prob' ? (0.04 + v / (hi || 1)) * hk * 1.7 : (0.08 + Math.abs(v) / max) * hk
        const a = act?.get(`${r},${c}`), isSel = r === selRow && c === selC, slot = `c${(c % 8) + 1}`
        let col: (string | number)[] = isSel ? ['neuron'] : a === 2 ? [slot] : a === 1 ? ['tile', slot, 0.45] : r === selRow ? ['tile', 'neuron', 0.22] : ['tile']
        if (v < 0 && kind === 'act' && (a || isSel)) col = [...col, 'slab', 0.38]
        if (showNew && !isSel && a !== 2 && r === nR - 1) col = [...col, 'ex', 0.5]
        if (masked) col = ['slab', 'tile', 0.25]
        else if (col.length === 1 && col[0] === 'tile' && picRows[r]) col = ['tile', 'bar', 0.4]
        else if (b.cells && !flat) col = ['tile', v < 0 ? 'ex' : 'neuron', 0.12 + 0.8 * Math.min(1, Math.abs(v) / max)]
        g.heights.push(hh); g.colors.push(col.length === 1 ? (col[0] as string) : col)
        g.tiles[r].push([b.x + (c - (nC - 1) / 2) * p, b.y - (r - (nR - 1) / 2) * p, hh])
      }
    }
    const tagk = `bar:${b.key}`
    const drawn = b.cols && R.size > nC ? `, the ${nC} most likely drawn` : R.size > nC ? `, first ${nC} columns drawn` : ''
    // A model with more than one tower names its axes by letter from the tensor's own shape; one tower keeps (B, T, C).
    const tn = spec.tensors.find((x) => x.id === b.key) ?? spec.tensors.find((x) => x.id === b.slice)
    const LET: Record<string, string> = { batch: 'B', tokens: 'T', patches: 'P', v_merged: 'P/4' }
    const ax = (a: string | number) => (typeof a === 'number' ? a : spec.axes[a] ?? 0)
    const shape = b.cells
      ? `(B, heads, ${fmtN(b.cells.side)}, ${fmtN(b.cells.side)}) = ${batch} x ${b.cells.heads} x ${fmtN(b.cells.side)} x ${fmtN(b.cells.side)}: one square per head, the first 2 x 2 of each drawn`
      : plan.legend.length > 3 && tn && !b.square
        ? `(${tn.axes.map((a, k) => (k < tn.axes.length - 1 && typeof a === 'string' && LET[a]) || fmtN(ax(a))).join(', ')}) = ${tn.axes.map((a) => fmtN(ax(a))).join(' x ')}${nR < ax(tn.axes[tn.axes.length - 2] ?? 0) ? `, ${nR} rows` : ''}${drawn ? `${nR < ax(tn.axes[tn.axes.length - 2] ?? 0) ? ' and' : ','}${drawn.slice(1)}` : ''}`
        : `(B, T, ${fmtN(R.size)}) = ${batch} x ${nR} x ${fmtN(R.size)}${drawn}`
    // A ruler under the bar, to one scale across the whole drawing.
    // A square bar shows every one of its columns, so its ruler is simply its own width, and says what the columns are.
    const broken = R.size > 3072, L = b.square ? g.w : broken ? 11 : Math.max(0.35, (R.size / 768) * 3), ry = b.y - g.h / 2 - 0.6
    const ra: V3 = [b.x - L / 2, ry, 0.1], rb: V3 = [b.x + L / 2, ry, 0.1]
    if (!b.cells) {
      if (broken) { rod(ra, [b.x - 0.5, ry, 0.1], 0.06, 'bar', 1); rod([b.x + 0.5, ry, 0.1], rb, 0.06, 'bar', 1) } else rod(ra, rb, 0.06, 'bar', 1)
      for (const e of [ra, rb]) rod([e[0], ry - 0.22, 0.1], [e[0], ry + 0.22, 0.1], 0.05, 'bar', 1)
      lab('*', 'ruler', b.x, ry - 0.55, 0.1, [['', b.square ? `${fmtN(R.size)} columns, one per position` : fmtN(R.size)]])
    } else {
      // the bank of heads: a thin frame round each head's patch, and what the whole thing is
      for (let h = 0; h < b.cells.heads; h++) wire([b.x + ((h % 8) * 2 + 1 - nC / 2) * p, b.y - (Math.floor(h / 8) * 2 + 1 - nR / 2) * p, 0.05], 2 * p, 2 * p, 0.02, 'neuron', 0.5)
      lab('*', 'ruler', b.x, ry - 0.55, 0.1, [['', `${b.cells.heads} x ${fmtN(b.cells.side)} x ${fmtN(b.cells.side)}`]])
      lab(tagk, 'pu', b.x, ry - 1.7, 0.1, [['', 'each small square is one head’s memory'], ['', 'purple is above zero, blue below'], ['', 'it is the same size at every token']])
    }
    const nm = b.heads && b.heads > 1 ? `${b.name}, head ${head + 1} of ${b.heads}${head > 0 && !R.real ? ' (saved for head 1 only)' : ''}` : b.square ? `${b.name}, head 1` : b.name
    lab(tagk, '', b.x, b.y + g.h / 2 + 0.5, 0, [['tag act', 'ACTIVATIONS'], ['nm', headCols.has(b.key) ? `${nm}, head ${head + 1}’s columns` : R.real || b.heads || state.quiet ? nm : `${nm} (not saved: drawn flat)`], ['', shape]], { anchor: 'bottom' })
    if (b.square && b.masked && nR > 2) {
      // the mask's edge: a token reads itself and what came before, never what comes after
      for (let r = 0; r < nR - 1; r++) {
        const xr = b.x + (r + 1 - nC / 2) * p, yt = b.y - (r - nR / 2) * p
        thin([xr, yt, 0.06], [xr, yt - p, 0.06], 'neuron', 0.9); thin([xr, yt - p, 0.06], [xr + p, yt - p, 0.06], 'neuron', 0.9)
      }
      lab(tagk, 'pu', b.x + g.w * 0.22, b.y + g.h * 0.24, 0.3, [['', 'masked:'], ['', 'no looking ahead']], { mode: undefined })
    }
    if (picRows.some(Boolean) && p >= 0.1) lab(tagk, 'or', b.x, ry - (b.square ? 1.9 : 1.5), 0.2, [['', 'orange rows: the picture’s tokens']])
    if (nh > 1) lab(tagk, 'or', b.x + g.w / 2 + 2.4, b.y + g.h / 2 + 0.2, -nh * 0.15, [['', `${b.heads} heads, one behind another`]])
    if (p >= 0.22 && !b.cells) for (let r = 0; r < nR; r++) lab(tagk, `word${r === selRow ? ' on' : ''}${r >= promptLen ? ' ans' : ''}${picRows[r] ? ' pic' : ''}`, b.x - g.w / 2 - 0.75, b.y - (r - (nR - 1) / 2) * p, 0.2, [['', rowName(b.slice, r)]])
    const names = columnNames(b)
    if (showNew) {
      lab(tagk, 'ex', b.x + g.w / 2 + 1.35, b.y - ((nR - 1) / 2) * p, 0.2, [['', 'new row']])
      const part = b.key.split('.').pop()
      const reads = plan.stops.filter((x) => x.part === 'scores' || x.part === 'mix').map((x) => plan.stops.indexOf(x) + 1)
      lab(tagk, 'ex', b.x, ry - 1.2, 0.2, [['', b.square ? 'one new row; the new column is masked for earlier rows'
        : (part === 'k' || part === 'v') && reads.length ? `only the blue row is new; the new row reads the rows above at steps ${reads.join(' and ')}`
          : 'only the blue row is new; the rows above are the same as last pass']])
    }
    if (names && selC >= 0 && names[selC]) lab(tagk, 'pu', b.x + (selC - (nC - 1) / 2) * p, b.y + g.h / 2 + 0.25, 0.3, [['', `“${names[selC]}”`]])
    bars.set(b.key, g); scene.grids.push(g)
    return g
  }
  for (const s of plan.stops) {
    const st = steps.get(s.id)!, mine = light ? light.makes.includes(s.id) : !focus || s.id === focus
    const pb = plan.bars.get(s.key)!
    makeBar(pb, mine && !pb.cells ? st.t : -1, mine && !pb.cells ? st.i : -1, s.id)
  }
  for (const e of plan.extraBars) makeBar(plan.bars.get(e.key)!, steps.get(e.rowOf)?.t ?? -1, -1, null)
  return {
    get: (key) => bars.get(key),
    tilePt: (k, r, c) => { const g = bars.get(k)!, t = g.tiles[Math.min(r, g.nR - 1)][Math.min(c, g.nC - 1)]; return [t[0], t[1], t[2] + 0.03] },
  }
}

export interface ModelDiagramWeightTableBlock {
  key: string
  rows: number[][]
  /** Its middle, and the size of a tile. */
  cx: number; cy: number; p: number
  /** The row and the tile picked out; -1 for none. */
  selRow: number; selC: number
  title: string; size: string; sub: string
  /** What is written beside the row picked out. */
  rowLabel: string
  tag: string
  pick?: { stop: string; rows: number[] }
  rowNames?: string[]; colNames?: string[]; rowsTitle?: string[]; colsTitle?: string[]
}

/** Draw a table of weights. Returns where a line to the tile picked out ends, and where one to its row does. */
export function drawModelDiagramWeightTableBlock(d: ModelDiagramDrawingBlock, table: ModelDiagramWeightTableBlock): { pt: V3; rowPt: V3 } {
  const { rows: rowsArr, cx, cy, p, selRow, selC, title, size, sub, rowLabel, tag, ...more } = table, { lab, wire } = d.pen, { scene } = d
  const nR = rowsArr.length, nC = rowsArr[0].length, w = nC * p, h = nR * p, hk = Math.min(1.1, p * 2.4)
  let max = 1e-9
  for (const row of rowsArr) for (const v of row) if (Math.abs(v) > max) max = Math.abs(v)
  scene.slabs.push({ c: [cx, cy, -0.07], w: w + 0.2, h: h + 0.2, d: 0.14, color: 'slab', opacity: 1, edge: 'muted', edgeOpacity: 1 })
  const g: ModelDiagramGridBlock = { key: more.key, cx, cy, p, nR, nC, w, h, heights: [], colors: [], pick: more.pick ?? null }
  let pt: V3 = [cx, cy, 0]
  for (let r = 0; r < nR; r++) for (let c = 0; c < nC; c++) {
    const v = rowsArr[r][c], hh = (0.08 + (Number.isFinite(v) ? Math.abs(v) / max : 0)) * hk, slot = `c${(c % 8) + 1}`
    g.heights.push(hh); g.colors.push(r === selRow ? (c === selC ? slot : ['tile', slot, 0.45]) : 'tile')
    if (r === selRow && c === selC) pt = [cx + (c - (nC - 1) / 2) * p, cy - (r - (nR - 1) / 2) * p, hh + 0.03]
  }
  scene.grids.push(g)
  more.rowNames?.forEach((nm, r) => lab(tag, `word${r === selRow ? ' on' : ''}`, cx - w / 2 - 0.75, cy - (r - (nR - 1) / 2) * p, 0.2, [['', nm]]))
  more.colNames?.forEach((nm, c) => lab(tag, 'ruler', cx + (c - (nC - 1) / 2) * p, cy - h / 2 - 0.3, 0.2, [['', nm]]))
  if (more.rowsTitle) lab(tag, 'pu', cx - w / 2 - 3.4, cy, 0.2, more.rowsTitle.map((x) => ['', x]))
  if (more.colsTitle) lab(tag, 'pu', cx, cy - h / 2 - 1.05, 0.2, more.colsTitle.map((x) => ['', x]))
  const ry = cy - (selRow - (nR - 1) / 2) * p, fd = Math.min(1.2, p * 3)
  if (selRow >= 0) wire([cx, ry, fd / 2], w + 0.08, p, fd, 'fg', 1)
  lab(tag, '', cx, cy + h / 2 + 0.55, 0, [['tag wt', 'WEIGHTS'], ['nm', title], ['', size], ...(sub ? sub.split('. ') : []).map((l) => ['', l])].filter((x) => x[1]) as [string, string][], { anchor: 'bottom', rank: 65 })
  if (selRow >= 0) lab(tag, 'word on', cx + w / 2 + 1.6, ry, 0.2, [['', rowLabel]], { mode: 'nudge' })
  return { pt, rowPt: [cx - w / 2 - 0.12, ry, 0.1] as V3 }
}
