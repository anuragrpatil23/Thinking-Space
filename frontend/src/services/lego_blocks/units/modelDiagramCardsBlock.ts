// The words under a model drawing: the card that says what is shown, the card of its weights, and the saved
// numbers of a bar that was clicked, as a table. Pure.
import { isModelMixUnitBlock, modelMixWeightsBlock } from './modelDiagramMixStepsBlock'
import { modelDiagramCountBlock as fmtN, modelDiagramSignedBlock as sg } from './modelDiagramNumbersBlock'
import type { ModelDiagramDrawingBlock } from './modelDiagramPenBlock'
import { modelDiagramSpecStepBlock } from './modelDiagramPlanBlock'
import type { ModelDiagramCardItemBlock } from './modelDiagramSceneBlock'
import { modelDiagramSumLinesBlock } from './modelDiagramWorkingsBlock'

/** The clicked bar's saved numbers, as a table; null when none is open. */
export function modelDiagramOpenCardBlock({ plan, state, readings: { barRows, columnNames, head, rowCount, rowName } }: ModelDiagramDrawingBlock): ModelDiagramCardItemBlock[] | null {
  const ob = state.open ? plan.bars.get(state.open) : undefined, R = ob ? barRows.get(ob.key) : undefined
  if (!ob || !R) return null
  const t = Math.max(0, Math.min(state.t, rowCount - 1))
  const rows = R.rows, nC = rows[0]?.length ?? 0
  let max = 1e-9
  for (const row of rows) for (const v of row) if (Number.isFinite(v) && Math.abs(v) > max) max = Math.abs(v)
  const fmt = (v: number) => (v === -Infinity ? 'masked' : Number.isNaN(v) ? '·' : R.kind === 'prob' ? `${(v * 100).toFixed(1)}%` : sg(v))
  const names = ob.cols ? columnNames(ob) : undefined
  const head1 = ob.square ? rows.map((_, c) => rowName(ob.slice, c)) : Array.from({ length: nC }, (_, c) => names?.[c] ?? String(c + 1))
  const table: { cells: string[]; on?: boolean; shade?: number[] }[] = [{ cells: [ob.cells ? '' : ob.square ? 'reads ↓ from →' : 'row', ...head1] }]
  rows.forEach((row, r) => table.push({
    cells: [ob.cells ? `heads ${Math.floor(r / 2) * 8 + 1} to ${Math.floor(r / 2) * 8 + 8}, line ${(r % 2) + 1}` : rowName(ob.slice, r), ...row.map(fmt)],
    shade: [0, ...row.map((v) => (Number.isFinite(v) ? Math.min(1, Math.abs(v) / max) : 0))],
    on: !ob.cells && r === t,
  }))
  const saved = R.real ? `${rows.length} rows x ${nC} columns of it are saved and shown here` : 'its numbers were not saved for this input, so the cells are empty'
  return [
    { t: 'h3', text: ob.heads && ob.heads > 1 ? `${ob.name}, head ${head + 1} of ${ob.heads}` : ob.name },
    { t: 'sizes', lines: [ob.cells ? `${ob.cells.heads} heads x ${fmtN(ob.cells.side)} x ${fmtN(ob.cells.side)}` : ob.square ? `${fmtN(R.size)} x ${fmtN(R.size)} drawn` : `each row is ${fmtN(R.size)} numbers wide`, saved] },
    { t: 'table', cls: 'mx', rows: table },
  ]
}

/** The whole model: its steps in words, and what goes into its parameter count. */
export function writeModelDiagramCardsBlock({ spec, scene: { what, weights: wts } }: ModelDiagramDrawingBlock) {
  what.push({ t: 'h2', text: 'The whole model' })
  for (const s of spec.steps) what.push({ t: 'p', text: s.text })
  what.push({ t: 'note', text: 'The orange ruler under each bar is its true width, all to one scale. Each bar draws its first columns as blocks, more of them for a wider row. Click a step name, or any block, to fly into that part.' })
  const blockOf = new Map(spec.blocks.map((b) => [b.id, b]))
  const sizeOf = (id: string) => { const t = spec.tensors.find((x) => x.id === id); return t ? t.axes.map((a) => (typeof a === 'number' ? a : spec.axes[a] ?? 0)) : [] }
  const rows: { cells: string[]; on?: boolean }[] = [{ cells: ['Where', 'Size', 'Weights', 'Across the model'] }]
  const counted = new Set<string>()
  let total = 0
  for (const op of spec.ops) for (const w of op.weights) {
    if (counted.has(w)) { rows.push({ cells: [`${op.id}: ${w}`, 'reused', '0', '0'] }); continue }
    counted.add(w)
    const dims = sizeOf(w), nw = dims.reduce((a, b) => a * b, 1), rep = op.block ? blockOf.get(op.block)?.repeat ?? 1 : 1
    total += nw * rep
    rows.push({ cells: [`${op.id}: ${w}`, dims.map(fmtN).join(' x '), fmtN(nw), rep > 1 ? `${fmtN(nw * rep)} across ${rep} blocks` : fmtN(nw)] })
  }
  rows.push({ cells: ['Total', '', '', fmtN(total)], on: true })
  wts.push({ t: 'h3', text: 'What goes into the parameter count' })
  wts.push({ t: 'p', text: 'A model’s parameter count is every weight added up: all the slopes, all the intercepts, and the scale and shift in each layer norm. For this model:' })
  wts.push({ t: 'table', cls: 'pc', rows })
}

/** The step in focus: what it does, its sum, its sizes, and the weights it has. */
export function writeModelDiagramStepCardsBlock({ spec, plan, steps, scene, readings: { barRows, batch, firstVec, head, rowName, word } }: ModelDiagramDrawingBlock, focus: string) {
  const { facts } = plan, { what, weights: wts } = scene
  const st = steps.get(focus)!, s = st.s, E = st.E, EL = st.EL, R = barRows.get(s.key)!, n = plan.stops.indexOf(s)
  scene.at = { t: st.t, i: st.i }
  const row = rowName(plan.bars.get(s.key)!.slice, st.t)
  what.push({ t: 'h2', text: `Step ${n + 1} of ${plan.stops.length}: ${s.chip}` })
  const own = spec.steps[modelDiagramSpecStepBlock(spec)(s) - 1]?.text
  if (own) what.push({ t: 'p', text: own })
  if (s.text) what.push({ t: 'p', text: s.text })
  let f = EL.formula ?? ''
  if (s.unit === 'relu') f = `y${st.i + 1} = ${s.act}( ${f.replace(/^y\d+ = /, '')} )`
  if (f && E.kind !== 'leaf') what.push({ t: 'formula', text: f })
  if (EL.kind === 'linear') { const eq = modelDiagramSumLinesBlock(st, row); if (eq.length) { what.push({ t: 'h3', text: 'The sum, written out' }); for (const l of eq) what.push({ t: 'formula', text: l }) } }
  const sizes = [`goes out: (B, T, ${fmtN(R.size)}) = ${batch} x ${R.rows.length} x ${fmtN(R.size)} = ${fmtN(batch * R.rows.length * R.size)} activations`]
  if (EL.kind === 'linear') {
    const nO = EL.nOut ?? 0, nI = EL.nIn ?? 0
    sizes.push(`this layer: ${fmtN(nO)} neurons x ${fmtN(nI)} slopes${EL.bias ? ` + ${fmtN(nO)} intercepts = ${fmtN(nO * nI + nO)}` : ` = ${fmtN(nO * nI)}`} weights`)
    sizes.push(`a neuron is as wide as its input (${fmtN(nI)}); how many neurons there are (${fmtN(nO)}) is a free choice`)
  }
  if (['scores', 'weights', 'mix'].includes(s.part)) sizes.push(`drawn for head ${head + 1} of ${facts.heads}; each head has its own ${facts.headWidth} columns of the queries, keys and values`)
  what.push({ t: 'sizes', lines: sizes })
  const exchanges = ['scores', 'weights', 'mix'].includes(s.part)
  const at = s.part === 'scores' || s.part === 'weights' ? `looking at position ${st.i + 1} (“${word(st.i)}”)` : `column ${st.i + 1} of ${fmtN(R.size)}`
  what.push({ t: 'note', text: `Shown at work on: position ${st.t + 1} (“${row}”), ${at}. The same thing happens at every position and for every example in the batch, each on its own${exchanges ? ', except that here a position does use the positions before it' : ''}.` })
  const mix = isModelMixUnitBlock(s.unit) ? modelMixWeightsBlock(s, { vec: firstVec, signed: sg }) : null
  if (EL.kind === 'linear') {
    const nO = EL.nOut ?? 0, nI = EL.nIn ?? 0
    wts.push({ t: 'h3', text: `The table drawn under this step, as numbers: 8 of its ${fmtN(nO)} neurons, 8 of each one’s ${fmtN(nI)} slopes` })
    if (EL.W && EL.W.length) {
      const rows: { cells: string[]; on?: boolean }[] = [{ cells: [''].concat([1, 2, 3, 4, 5, 6, 7, 8].map((c) => `x${c}`), ['…', EL.Wb ? 'intercept' : '']) }]
      EL.W.forEach((r, j) => { if (j > 7 && j !== st.i) return; rows.push({ cells: [`y${j + 1} :`].concat(r.slice(0, 8).map(sg), ['…', EL.Wb ? sg(EL.Wb[j]) : '']), on: j === st.i }) })
      wts.push({ t: 'table', cls: 'mx', rows, pickRows: EL.W.map((_, j) => j).filter((j) => j <= 7 || j === st.i) })
    }
    wts.push({ t: 'note', text: `The whole matrix is ${fmtN(nO)} rows by ${fmtN(nI)} columns. These numbers stay the same for every prompt. Only the blocks in the drawing change.` })
  } else if (s.unit === 'lookup') {
    wts.push({ t: 'h3', text: plan.embed && plan.embed.tables.length > 1 ? 'Two lookup tables' : 'A lookup table' })
    wts.push({ t: 'note', text: `${plan.embed?.tables.map((tb) => `The ${tb.title}: ${tb.size}.`).join(' ')} A lookup picks one row. There is no sum over inputs and no neuron here.` })
  } else if (mix) {
    wts.push({ t: 'h3', text: mix.title }, { t: 'note', text: mix.text })
  } else if (E.kind === 'norm') {
    wts.push({ t: 'h3', text: `A scale and a shift per column: ${fmtN(2 * R.size)} weights` })
    wts.push({ t: 'note', text: `Layer norm has one scale and one shift for each of the ${fmtN(R.size)} columns. The mean and the spread are not weights. They are worked out fresh from each row.` })
  } else {
    wts.push({ t: 'h3', text: 'None in this step' })
    wts.push({ t: 'note', text: `This step has no weights of its own. It only combines activations that earlier steps produced${s.part === 'scores' ? ', which is why the same step works for any pair of positions.' : '.'}` })
  }
}
