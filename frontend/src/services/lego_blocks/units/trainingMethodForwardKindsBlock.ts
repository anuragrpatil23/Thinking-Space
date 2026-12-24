// The parts of a training method that stand before the loss, each as one registry entry: the world and the
// sample read, the questions kept out, the batch, the share bars (the target, and the guess inside it), the
// log ladder, and the loss over the run. Each draws about its own middle from the run it is handed, and
// knows nothing of the method it is in or of where any other part stands. Pure.
import type { MethodPartBlock } from './methodDiagramFormatBlock'
import type { ModelDiagramCardItemBlock, ModelDiagramColBlock, ModelDiagramVec3Block } from './modelDiagramSceneBlock'
import { methodNumberBlock, type MethodPartContextBlock, type MethodPartKindBlock, type MethodPartSizingBlock, type MethodShapeBlock } from './methodDiagramPartsBlock'
import { TRAINING_AREA_SLOT_BLOCK, TRAINING_SLOPE_COLOUR_BLOCK, trainingMethodPenBlock, trainingReadsOnlyBlock } from './trainingMethodPenBlock'
import { TRAINING_PICK_BASE_BLOCK, TRAINING_PICK_KEY_BLOCK, trainingWrapBlock, type TrainingMethodRunBlock } from './trainingMethodSourceBlock'
import { TRAINING_AREA_ORDER } from './trainingRunFormatBlock'
import { formatCountBlock, formatShareBlock, formatStepBlock, thinOnLogAxisBlock } from './trainingPictureMathBlock'

type V3 = ModelDiagramVec3Block
type Col = ModelDiagramColBlock
type Card = ModelDiagramCardItemBlock[]
const AREA = TRAINING_AREA_SLOT_BLOCK
const none = (): Card => []
const right = (r: TrainingMethodRunBlock) => (r.focus ? `“${r.nameOf(r.focus.right)}”` : 'the right piece')

// ---------------------------------------------------------------- the world, and the sample read

const GLOBE = 4.6
/** A globe whose lands are the areas of maths, and beside it the small block that was read. */
function drawWorld(_: MethodPartBlock, cx: number, cy: number, c: MethodPartContextBlock): void {
  const { run } = c.run!, { scene } = c, { tag, lab, thin, flow } = trainingMethodPenBlock(c), id = c.stop
  const WX = cx + 1, y = cy + 1.5, areas = TRAINING_AREA_ORDER.filter((a) => run.windows.some((w) => w.area === a))
  const all = areas.length ? areas : TRAINING_AREA_ORDER
  const R = GLOBE, edge = WX - 6.5, gx = edge - R, G: V3 = [gx, y + 0.4, 0]
  // points spread evenly over a ball (a sunflower spiral), turned a little so no land sits dead centre
  const spread = (n: number, k: number): V3 => {
    const yy = 1 - (2 * (k + 0.5)) / n, r = Math.sqrt(Math.max(0, 1 - yy * yy)), t = k * 2.399963
    const v: V3 = [r * Math.cos(t), yy, r * Math.sin(t)], c1 = Math.cos(0.5), s1 = Math.sin(0.5), c2 = Math.cos(0.35), s2 = Math.sin(0.35)
    const x1 = v[0] * c1 + v[2] * s1, z1 = -v[0] * s1 + v[2] * c1
    return [x1, v[1] * c2 - z1 * s2, v[1] * s2 + z1 * c2]
  }
  const homes = all.map((_a, k) => spread(all.length, k))
  const on = (v: V3, r: number): V3 => [G[0] + v[0] * r, G[1] + v[1] * r, G[2] + v[2] * r]
  // the sea: one ball. The lands: small points on it, each the colour of the nearest area's home, with ragged coasts
  scene.dots.push({ p: G, r: R * 0.96, color: ['tile', 'c4', 0.5] })
  const N = 900, taken: { p: V3; slot: Col }[] = []
  for (let k = 0; k < N; k++) {
    const v = spread(N, k)
    let best = 0, top = -9, second = -9
    homes.forEach((h, n) => {
      const d = v[0] * h[0] + v[1] * h[1] + v[2] * h[2] + 0.05 * Math.sin(k * 12.9898 + n * 78.233) + 0.04 * Math.sin(v[0] * 9 + n) * Math.cos(v[1] * 7 - n)
      if (d > top) { second = top; top = d; best = n } else if (d > second) second = d
    })
    // each area is a land around its home; the rest is sea
    if (top < 0.86 || top - second < 0.04) continue
    const slot = AREA[all[best]] ?? 'c7', p = on(v, R)
    scene.dots.push({ p, r: 0.17, color: slot })
    if (v[2] > 0.2 && v[0] > 0 && taken.length < 14 && k % 7 === 0) taken.push({ p, slot })
  }
  // the tilted axis, and the line round the middle
  const ax: V3 = [Math.sin(0.41), Math.cos(0.41), 0]
  thin(on(ax, -R * 1.25), on(ax, R * 1.25), 'muted', 0.8)
  for (let k = 0; k < 48; k++) {
    const t0 = (k / 48) * Math.PI * 2, t1 = ((k + 1) / 48) * Math.PI * 2
    const ring = (t: number): V3 => [Math.cos(t) * Math.cos(0.41), -Math.cos(t) * Math.sin(0.41), Math.sin(t)]
    thin(on(ring(t0), R * 1.02), on(ring(t1), R * 1.02), 'muted', 0.55)
  }
  // a land facing the reader is named on it; one near the rim or behind is named just outside the rim
  homes.forEach((h, n) => {
    const flat = Math.hypot(h[0], h[1]), out = h[2] > 0.55 ? 1.12 : (R * 1.28) / Math.max(0.2, flat) / R
    const z = h[2] > 0.55 ? h[2] * R * 1.12 : Math.max(0, h[2]) * R
    lab(tag, 'pill', G[0] + h[0] * R * out, G[1] + h[1] * R * out, z, [['', all[n]]], { mode: 'nudge', rank: 60 })
  })
  // the sample: a few points lifted off the globe into one small solid block
  for (const t of taken) thin(t.p, [WX - 2.7, y + (t.p[1] - G[1]) * 0.2, 0.6], t.slot, 0.7)
  scene.slabs.push({ c: [WX, y, 0], w: 5.4, h: 2.6, d: 2.2, color: ['tile', 'neuron', 0.35], opacity: 1, edge: 'neuron', edgeOpacity: 1, pick: { stop: id } })
  lab('*', 'pu', WX + 10.5, y + 2.4, 0.2, [['', run.questions_read ? `read: ${formatCountBlock(run.questions_read)} questions` : 'the text that was read']], { mode: 'slide', rank: 96 })
  lab(tag, '', gx, y - R - 1.4, 0, [['nm', 'The world: every question these areas of maths can ask'], ['', 'each colour is one area. How large each one is was not recorded. Drag to turn']])
  lab(tag, 'pu', WX + 8.5, y - 2.4, 0.2, [['', run.pieces_read ? `${formatCountBlock(run.pieces_read)} pieces, over ${formatStepBlock(run.steps ?? 0)} training steps` : ''], ['', `dataset ${run.dataset}`]])
  if (run.held_back.length) lab(tag, 'or', gx, y - R - 3.4, 0.2, [['', `${run.held_back.length} questions were kept out of the sample: the model never reads them`]])
  const a: V3 = [edge + 1.3, y, 0.2], b: V3 = [WX - 3.1, y, 0.2]
  flow([a, b], 'fg', 0.07)
  lab(tag, '', (a[0] + b[0]) / 2, y + 1.0, 0.2, [['', 'a sample']])
}
function cardWorld(_: MethodPartBlock, c: MethodPartContextBlock): Card {
  const { run } = c.run!
  return [
    { t: 'sizes', lines: [...(run.questions_read ? [`read: ${formatCountBlock(run.questions_read)} questions${run.pieces_read ? `, ${formatCountBlock(run.pieces_read)} pieces` : ''}`] : []), `kept out: ${run.held_back.length} questions, to test on what it never saw`] },
    { t: 'note', text: 'How many questions of each kind were read was not recorded with the run.' },
  ]
}

// ---------------------------------------------------------------- the questions kept out

const ISLAND = 0.78
const islandShape = (r: TrainingMethodRunBlock) => { const n = r.run.held_back.length, nC = Math.min(5, n); return { n, nC, nR: Math.ceil(n / nC) } }
/** One tile each on a small island: taller and darker the surer the model is of its weakest answer piece at this training step. They are never read, so this is the test. */
function drawHeldBack(_: MethodPartBlock, cx: number, cy: number, c: MethodPartContextBlock): void {
  const { run, snapshot } = c.run!, { scene } = c, { tag, lab } = trainingMethodPenBlock(c), id = c.stop
  const { n, nC, nR } = islandShape(c.run!), P = ISLAND, ix = cx, iy = cy + 0.6
  const weak = run.held_back.map((_h, k) => { const sh = snapshot?.held_back[k] ?? []; return sh.length ? Math.min(...sh) : null })
  const heights = new Array<number>(nR * nC).fill(0.02), colors = new Array<Col>(nR * nC).fill('slab')
  weak.forEach((w, k) => { heights[k] = 0.06 + (w ?? 0) * 1.3; colors[k] = ['tile', 'neuron', 0.1 + 0.9 * (w ?? 0)] })
  scene.grids.push({ key: `${id}.heldback`, cx: ix, cy: iy, p: P, nR, nC, w: nC * P, h: nR * P, heights, colors, pick: { stop: id } })
  scene.slabs.push({ c: [ix, iy, -0.07], w: nC * P + 0.3, h: nR * P + 0.3, d: 0.14, color: 'slab', opacity: 1, edge: 'bar', edgeOpacity: 1, pick: { stop: id } })
  const sure = weak.filter((w) => w !== null && w > 0.5).length
  lab('*', 'or', ix, iy + (nR * P) / 2 + 0.9, 0.2, [['', `kept out: ${n}`]], { mode: 'slide', rank: 94 })
  lab('*', 'pill', ix, iy - (nR * P) / 2 - 0.9, 0.3, [['', snapshot ? `${sure} of ${n} right` : 'loading']], { mode: 'nudge', rank: 95 })
  lab(tag, '', ix, iy - (nR * P) / 2 - 2.1, 0.2, [['', 'never read in training'], ['', 'a tile is one question: taller, surer']])
}
/** Each question kept out, with its answer and the share the model gives its weakest piece at this step. */
function cardHeldBack(_: MethodPartBlock, c: MethodPartContextBlock): Card {
  const { run, snapshot } = c.run!
  const names = new Map(run.menu.map((m) => [m.id, m.piece]))
  const rows = [{ cells: ['never read', 'answer', 'weakest'] }, ...run.held_back.map((h, k) => {
    const sh = snapshot?.held_back[k] ?? [], weak = sh.length ? Math.min(...sh) : null
    // the answer's pieces are the ones after the separator; the last is the end mark
    const answer = h.pieces.slice(h.sep + 1, h.sep + 1 + Math.max(0, sh.length - 1)).map((id) => names.get(id) ?? '').join('')
    const asked = h.text.split('<sep>')[0]
    return { cells: [asked.length > 22 ? `${asked.slice(0, 21)}…` : asked, answer.length > 9 ? `${answer.slice(0, 8)}…` : answer, weak === null ? '' : formatShareBlock(weak)], on: weak !== null && weak > 0.5 }
  })]
  return [{ t: 'table', cls: 'mx', rows }]
}

// ---------------------------------------------------------------- the text, as a batch

const SP = 0.2, SC = 128, STRIP = 1.35
/** Each saved window a strip of pieces, coloured by its area of maths. A click on a piece follows it. */
function drawBatch(_: MethodPartBlock, cx: number, cy: number, c: MethodPartContextBlock): void {
  const { run, focus, nameOf } = c.run!, { scene } = c, { tag, lab, caption } = trainingMethodPenBlock(c), id = c.stop
  const WX = cx, WY = cy, stripsH = run.windows.length * STRIP
  run.windows.forEach((w, n) => {
    const nR = Math.ceil(w.pieces.length / SC), y = WY + stripsH / 2 - 0.55 - n * STRIP
    const slot = AREA[w.area] ?? 'c7', q = focus && focus.window === n ? focus.question : null
    const heights: number[] = [], colors: Col[] = []
    for (let i = 0; i < nR * SC; i++) {
      const part = w.part[i], inQ = !!q && i >= q.start && i < q.start + q.length, here = !!focus && focus.window === n && focus.position === i, next = !!focus && focus.window === n && focus.position + 1 === i
      heights.push(i >= w.pieces.length ? 0.01 : here || next ? 0.7 : inQ ? 0.34 : part === 'a' ? 0.2 : 0.08)
      colors.push(i >= w.pieces.length ? 'slab' : here ? 'neuron' : next ? 'fg' : part === '-' ? ['slab', slot, 0.25] : ['tile', slot, inQ ? 1 : part === 'a' ? 0.85 : 0.5])
    }
    scene.slabs.push({ c: [WX, y, -0.06], w: SC * SP + 0.16, h: nR * SP + 0.16, d: 0.1, color: 'slab', opacity: 1, edge: slot, edgeOpacity: 0.9 })
    scene.grids.push({ key: `${id}.${n}`, cx: WX, cy: y, p: SP, nR, nC: SC, w: SC * SP, h: nR * SP, heights, colors, pick: { stop: id, sel: { key: TRAINING_PICK_KEY_BLOCK, base: n * TRAINING_PICK_BASE_BLOCK } } })
    lab(tag, 'word', WX - (SC * SP) / 2 - 2.4, y, 0.2, [['', w.area]])
  })
  // a piece clicked in the batch is followed in place of the run's chosen position, and said so in every view
  if (focus && focus.index < 0) lab('*', 'pill', WX, WY - stripsH / 2 - 0.75, 0.4, [['', `following the piece you picked: next is “${nameOf(focus.right)}”`]], { mode: 'nudge', rank: 96 })
  else lab(tag, '', WX, WY - stripsH / 2 - 0.75, 0.2, [['', 'click any piece to follow it through the picture']])
  const batch = run.batch_windows ?? run.windows.length
  caption(WX, WY + stripsH / 2 + 0.5, 'act', 'THE BATCH', `${run.windows.length} windows of text, ${formatCountBlock(run.model.window)} pieces each`, [`a batch is ${formatCountBlock(batch)} windows; these ${run.windows.length} were saved. A colour is an area of maths; tall tiles are answers`])
  if (focus?.question) {
    const [ask, answer] = focus.question.text.replace(/<end>$/, '').split('<sep>')
    const lines = trainingWrapBlock(ask ?? '', 60)
    lab(tag, 'word on', WX, WY - stripsH / 2 - 1.2 - lines.length * 0.3, 0.2, [...lines.map((l) => ['', l] as [string, string]), ['', `answer: ${answer ?? ''}`]])
  }
}
function cardBatch(_: MethodPartBlock, c: MethodPartContextBlock): Card {
  const r = c.run!
  return r.focus?.question ? [{ t: 'sizes', lines: [`followed: ${r.focus.question.text.replace('<sep>', '  →  ').replace('<end>', '')}`, `the next piece is ${right(r)}`] }] : []
}

// ---------------------------------------------------------------- the share bars: the target, and the guess inside it

const PITCH = 1.5, CH = 6.4
const barsWide = (r: TrainingMethodRunBlock) => r.shares.length * PITCH
function outline(c: MethodPartContextBlock, x: number, base: number, share: number): void {
  c.scene.slabs.push({ c: [x, base + (share * CH) / 2, 0], w: 1.0, h: Math.max(0.04, share * CH), d: 1.0, color: 'bar', opacity: 0.18, edge: 'bar', edgeOpacity: 1, pick: { stop: c.stop } })
}
/** What the text does: the counted shares, fixed for the whole run. */
function drawTarget(_: MethodPartBlock, cx: number, cy: number, c: MethodPartContextBlock): void {
  const { shares: cols, focus } = c.run!, { tag, lab, rod, caption } = trainingMethodPenBlock(c)
  const TB = cy - (CH + 2.6) / 2 + 1.6, x0 = cx - ((cols.length - 1) / 2) * PITCH, target = focus?.target ?? null
  cols.forEach((col, n) => {
    const x = x0 + n * PITCH
    if (col.counted !== null && col.counted > 0) { outline(c, x, TB, col.counted); lab(tag, 'or', x, TB + col.counted * CH + 0.45, 0.2, [['', formatShareBlock(col.counted)]], { mode: 'fixed' }) }
    lab(tag, `word${col.right ? ' on' : ''}`, x, TB - 0.55, 0.2, [['', col.name]])
  })
  rod([x0 - PITCH * 0.6, TB, 0], [x0 + (cols.length - 0.4) * PITCH, TB, 0], 0.05, 'bar')
  caption(cx, TB + CH + 1.0, 'act', 'THE TARGET', focus?.part === 'a' ? 'The maths decides the next piece' : `Counted in the text: ${target?.label.replace('counted, ', '') ?? ''}`, [target?.times ? `these last pieces came up ${formatCountBlock(target.times)} times` : 'an outline never moves: it is the same at every training step'])
}
function cardTarget(_: MethodPartBlock, c: MethodPartContextBlock): Card {
  const r = c.run!
  return [
    { t: 'p', text: r.focus?.part === 'a' ? `An answer piece: the maths decides it, so the whole target is on ${right(r)}.` : 'A question piece: many pieces could follow, so the target is what the text really does, counted over all of it.' },
    { t: 'note', text: 'Counted shares were saved from the last 1, 2 and 3 pieces. The shares the maths itself would give a question piece were not recorded.' },
  ]
}
/** The model's guess: the filling, set inside the outlines of the target it reads. */
function drawGuess(part: MethodPartBlock, cx: number, cy: number, c: MethodPartContextBlock): void {
  const { shares: cols, savedOnly, focus } = c.run!, { scene } = c, { tag, lab, rod, caption } = trainingMethodPenBlock(c), id = c.stop
  const CB = cy - (CH + 3.2) / 2 + 2.2, x0 = cx - ((cols.length - 1) / 2) * PITCH
  const held = part.in.some((from) => c.parts.get(from)?.kind === 'chances' && c.parts.get(from)?.as === 'target')
  cols.forEach((col, n) => {
    const x = x0 + n * PITCH, g = col.guess ?? 0
    if (held && col.counted !== null && col.counted > 0) outline(c, x, CB, col.counted)
    scene.slabs.push({ c: [x, CB + Math.max(0.03, g * CH) / 2, 0], w: 0.62, h: Math.max(0.03, g * CH), d: 0.62, color: col.right ? 'neuron' : ['tile', 'neuron', 0.45], opacity: 1, edge: 'neuron', edgeOpacity: col.guess === null ? 0.3 : 0.9, pick: { stop: id } })
    lab(tag, `word${col.right ? ' on' : ''}`, x, CB - 0.55, 0.2, [['', col.name]])
    lab(tag, 'pu', x, CB - 1.15, 0.2, [['', col.guess === null ? (savedOnly && focus?.guessed ? 'not saved' : '·') : formatShareBlock(col.guess)]], { mode: 'fixed' })
  })
  rod([x0 - PITCH * 0.6, CB, 0], [x0 + (cols.length - 0.4) * PITCH, CB, 0], 0.05, 'bar')
  caption(cx, CB + CH + 1.0, 'act', 'SHARES', held ? 'The guess, inside the target' : 'The guess', [held ? 'purple: the share the model gives each piece now. Orange outline: the target' : 'purple: the share the model gives each piece now'])
}
function cardGuess(_: MethodPartBlock, c: MethodPartContextBlock): Card {
  const r = c.run!, out: Card = []
  if (r.focus?.partial) out.push({ t: 'note', text: 'At a piece you pick, the run saved the right piece’s share and the 16 most likely pieces. Any other piece is marked “not saved” and has no column; its share is inside “other”. The run’s 12 chosen positions have every share.' })
  if (r.guessedRight !== null) out.push({ t: 'sizes', lines: [`guessed share of ${right(r)}: ${formatShareBlock(r.guessedRight)}`, r.targetRight !== null ? `its target: ${formatShareBlock(r.targetRight)}` : 'its target is not among the counted pieces saved'] })
  return out
}
/** The guessed shares, largest first, with the target beside each. */
function tableShares(_: MethodPartBlock, c: MethodPartContextBlock): Card | null {
  const { snapshot, focus, nameOf } = c.run!
  if (!snapshot || !focus?.guessed) return null
  const guessed = focus.guessed
  const ids = guessed.map((_g, k) => k).sort((a, b) => guessed[b] - guessed[a]).slice(0, 12)
  if (!ids.includes(focus.right) && focus.right >= 0) ids.push(focus.right)
  const counted = (pid: number) => (focus.target?.ids.includes(pid) ? formatShareBlock(focus.target.shares[focus.target.ids.indexOf(pid)]) : '')
  return [
    { t: 'h3', text: `The guessed shares at training step ${formatStepBlock(snapshot.step)}, largest first` },
    { t: 'table', cls: 'mx', rows: [{ cells: ['piece', 'guessed', 'target'] }, ...ids.map((pid) => ({ cells: [nameOf(pid), formatShareBlock(guessed[pid]), counted(pid)], on: pid === focus.right }))] },
  ]
}

// ---------------------------------------------------------------- the gap, on the log ladder

const RUNG = 1.02
const rungs = (r: TrainingMethodRunBlock) => Math.max(2, Math.ceil(Math.log(r.run.model.vocab)) + 1)
/** The right piece's share on a ladder where every rung down is one more division by e. */
function drawLadder(_: MethodPartBlock, cx: number, cy: number, c: MethodPartContextBlock): void {
  const { focus, guessedRight, targetRight } = c.run!, { scene } = c, { tag, lab, rod } = trainingMethodPenBlock(c)
  const RUNGS = rungs(c.run!), LX = cx - 1.75, LT = cy + (RUNGS * RUNG) / 2
  const depthY = (share: number) => LT - Math.min(RUNGS, Math.max(0, -Math.log(Math.max(share, 1e-12)))) * RUNG
  const lossNow = guessedRight !== null ? -Math.log(Math.max(guessedRight, 1e-12)) : null, floor = targetRight !== null && targetRight > 0 ? -Math.log(targetRight) : null
  for (const dx of [-1, 1]) rod([LX + dx, LT + 0.3, 0], [LX + dx, LT - RUNGS * RUNG - 0.3, 0], 0.07, 'bar')
  for (let k = 0; k <= RUNGS; k++) {
    rod([LX - 1, LT - k * RUNG, 0], [LX + 1, LT - k * RUNG, 0], 0.045, 'bar', 0.9)
    lab(tag, 'ruler', LX - 3.3, LT - k * RUNG, 0.2, [['', k === 0 ? 'share 100%' : `${k} down: ${formatShareBlock(Math.exp(-k))}`]])
  }
  if (floor !== null) {
    const y = depthY(targetRight!)
    rod([LX - 1.5, y, 0.1], [LX + 1.5, y, 0.1], 0.11, 'bar')
    lab(tag, 'or', LX + 6.4, y + 0.36, 0.2, [['', focus?.part === 'a' ? 'the floor: the maths gives the right piece 100%' : `the floor: counted share ${formatShareBlock(targetRight!)}, ${methodNumberBlock(floor)} down`]])
  } else if (focus) lab(tag, 'or', LX + 6.4, LT + 0.36, 0.2, [['', 'the floor for this piece was not recorded']])
  if (lossNow !== null) {
    const y = depthY(guessedRight!)
    scene.dots.push({ p: [LX, y, 0.2], r: 0.42, color: 'neuron' })
    lab(tag, 'pill', LX + 5.6, y - 0.4, 0.4, [['', `guessed ${formatShareBlock(guessedRight!)}: ${methodNumberBlock(lossNow)} down`]], { mode: 'nudge' })
    if (floor !== null && lossNow - floor > 0.02) {
      const a: V3 = [LX, depthY(targetRight!), 0.2], b: V3 = [LX, y, 0.2]
      rod(a, b, 0.11, TRAINING_SLOPE_COLOUR_BLOCK)
      lab(tag, 'pill', LX - 8.2, (a[1] + b[1]) / 2, 0.4, [['', `the gap: ${methodNumberBlock(lossNow - floor)}`]], { slot: 2, mode: 'nudge' })
    }
  }
}
function cardLadder(_: MethodPartBlock, c: MethodPartContextBlock): Card {
  const r = c.run!, out: Card = []
  if (r.guessedRight !== null) out.push({ t: 'formula', text: `loss = −ln( ${formatShareBlock(r.guessedRight)} ) = ${methodNumberBlock(-Math.log(Math.max(r.guessedRight, 1e-12)))}`, })
  if (r.snapshot && r.snapshot.drawn_loss !== null) out.push({ t: 'sizes', lines: [`averaged over the saved batch at ${r.stepWords}: ${methodNumberBlock(r.snapshot.drawn_loss)}`] })
  return out
}

// ---------------------------------------------------------------- the loss over the whole run

const CW = 24, CHH = 9.5
/**
 * One line for each area, and where this training step is on it. A flat chart on purpose: loss against step has
 * one real axis, and the areas are kinds, so depth would only hide lines.
 */
function drawCurve(_: MethodPartBlock, cx: number, cy: number, c: MethodPartContextBlock): void {
  const { run, snapshot } = c.run!, curve = c.run!.curve!, { scene } = c, { tag, lab, rod, thin } = trainingMethodPenBlock(c)
  const W = CW, H = CHH, x0 = cx - 14, y0 = cy - 13.7 / 2 + 2.2, last = run.steps ?? run.snapshot_steps[run.snapshot_steps.length - 1] ?? 1
  const areas = TRAINING_AREA_ORDER.filter((a) => curve.train.some((p) => p.answer_loss_by_area[a] !== undefined))
  const lines = areas.map((a) => ({ a, pts: thinOnLogAxisBlock(curve.train.filter((p) => p.answer_loss_by_area[a] !== undefined).map((p) => [p.step, p.answer_loss_by_area[a]] as [number, number]), last, 60) }))
  const top = Math.max(1e-9, ...lines.flatMap((l) => l.pts.map((p) => p[1])))
  // the axis starts at the first step the run wrote a loss for, so the lines fill the chart
  const from = Math.max(1, curve.train[0].step), span = Math.log(Math.max(from + 1, last) / from)
  const P = (step: number, v: number): V3 => [x0 + Math.min(1, Math.max(0, Math.log(Math.max(step, from) / from) / span)) * W, y0 + (Math.min(top, Math.max(0, v)) / top) * H, 0.1]
  rod([x0, y0, 0.1], [x0 + W, y0, 0.1], 0.05, 'muted'); rod([x0, y0, 0.1], [x0, y0 + H, 0.1], 0.05, 'muted')
  for (const l of lines) for (let k = 0; k + 1 < l.pts.length; k++) rod(P(l.pts[k][0], l.pts[k][1]), P(l.pts[k + 1][0], l.pts[k + 1][1]), 0.045, AREA[l.a] ?? 'c7')
  // each area is named at the right end of its line, in the line's colour. Lines that end close together have
  // their names moved apart, lowest first, and a thin line of the same colour leads from each name to its line.
  const GAP = 1, ends = lines.filter((l) => l.pts.length).map((l) => ({ a: l.a, end: P(l.pts[l.pts.length - 1][0], l.pts[l.pts.length - 1][1]), y: 0 })).sort((p, q) => p.end[1] - q.end[1])
  ends.forEach((e, k) => { e.y = k === 0 ? Math.max(e.end[1], y0 + 0.2) : Math.max(e.end[1], ends[k - 1].y + GAP) })
  for (const e of ends) {
    const slot = AREA[e.a] ?? 'c7'
    thin(e.end, [x0 + W + 0.8, e.y, 0.1], slot, 0.8)
    lab(tag, `area ${slot}`, x0 + W + 3.2, e.y, 0.2, [['', e.a]], { mode: 'fixed' })
  }
  if (snapshot) {
    const x = P(snapshot.step, 0)[0]
    rod([x, y0, 0.15], [x, y0 + H, 0.15], 0.05, 'fg')
    if (snapshot.drawn_loss !== null) { scene.dots.push({ p: [x, P(0, snapshot.drawn_loss)[1], 0.2], r: 0.3, color: 'neuron' }); lab('*', 'pill', x + 2.4, P(0, snapshot.drawn_loss)[1] + 0.7, 0.4, [['', `loss ${methodNumberBlock(snapshot.drawn_loss)}`]], { mode: 'nudge', rank: 97 }) }
  }
  lab('*', 'pu', x0 + W / 2, y0 + H + 0.8, 0.2, [['', 'the loss, over the whole run']], { mode: 'slide', rank: 96 })
  lab(tag, 'ruler', x0 - 1.0, y0 + H, 0.2, [['', top.toFixed(1)]]); lab(tag, 'ruler', x0 - 0.8, y0 + 0.35, 0.2, [['', '0']])
  for (let d = from; d <= last; d *= 10) lab(tag, 'ruler', P(d, 0)[0], y0 - 0.55, 0.2, [['', `step ${formatCountBlock(d)}`]])
  lab(tag, '', x0 + W / 2, y0 - 1.4, 0.2, [['', 'one line for each area of maths, on the answers; the purple point is the whole saved batch']])
}

// ---------------------------------------------------------------- the entries

const only = trainingReadsOnlyBlock
const size = (f: (r: TrainingMethodRunBlock) => MethodShapeBlock | null) => (_: MethodPartBlock, c: MethodPartSizingBlock) => (c.run ? f(c.run) : null)

/** New kinds: the world a training run samples from, the questions it keeps out, and its loss over the whole run. */
export const TRAINING_FORWARD_KINDS_BLOCK = {
  world: { gives: () => 'world', reads: (_, gives, said) => (gives.length ? `the world is given, not worked out; ${said}` : null), size: size(() => ({ w: 32, h: 15 })), draw: drawWorld, card: cardWorld },
  held_back: {
    gives: () => 'nothing', reads: (_, gives, said) => (only(gives, ['world']) ? null : `the questions kept out are kept out of one world; ${said}`),
    size: size((r) => (r.run.held_back.length ? { w: 13, h: islandShape(r).nR * ISLAND + 6.6 } : null)), draw: drawHeldBack, card: cardHeldBack, inkIn: 'bar',
  },
  curve: {
    gives: () => 'nothing', reads: (_, gives, said) => (only(gives, ['words']) ? null : `a curve over the run is the curve of one mark; ${said}`),
    size: size((r) => (r.curve && r.curve.train.length ? { w: 34, h: 13.7 } : null)), draw: drawCurve, card: none, inkIn: 'muted',
  },
} satisfies Record<string, MethodPartKindBlock>

/** Other drawings of kinds a method already has: the text as a batch, chances as share bars, and a surprise as a ladder. */
export const TRAINING_FORWARD_DRAWINGS_BLOCK = {
  text: { batch: { gives: () => 'text', reads: (_, gives, said) => (!gives.length || only(gives, ['world']) ? null : `a batch reads nothing, or the world it is a sample of; ${said}`), size: size((r) => ({ w: 36, h: r.run.windows.length * STRIP + 8 })), draw: drawBatch, card: cardBatch } },
  chances: {
    target: { gives: () => 'chances', reads: (_, gives, said) => (only(gives, ['world', 'text']) ? null : `a target is counted in the text, or in the world it is a sample of; ${said}`), size: size((r) => ({ w: barsWide(r) + 3, h: CH + 2.6 })), draw: drawTarget, card: cardTarget, table: tableShares, ink: 'bar', inkIn: 'bar', sign: 'count' },
    bars: { gives: () => 'chances', reads: (_, gives, said) => (only(gives, ['model']) || only(gives, ['model'], ['chances']) ? null : `share bars come from one model, and may be held against a target; ${said}`), size: size((r) => ({ w: barsWide(r) + 3, h: CH + 3.2 })), draw: drawGuess, card: cardGuess, table: tableShares },
  },
  mark: {
    ladder: {
      gives: () => 'words', reads: (part, gives, said) => (part.rule === 'surprise' && (only(gives, ['words']) || only(gives, ['chances'], ['text'])) ? null : `a ladder is a surprise mark: it reads one pick, or chances and the text whose next piece is picked; ${said}`),
      size: size((r) => ({ w: 23.5, h: rungs(r) * RUNG + 1.2 })), draw: drawLadder, card: cardLadder, table: tableShares, sign: '−ln', joined: (part) => part.in.slice(0, 1),
    },
  },
} satisfies Record<string, Record<string, MethodPartKindBlock>>
