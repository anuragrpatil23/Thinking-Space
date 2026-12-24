// The eleven kinds of part a method drawn on words has, each as one registry entry: what it gives and reads,
// its size, its drawing, its card and its numbers. The four kinds laid out on the words (text, chances, pick,
// mark) share one drawing, so a word is in the same place in every one. Pure.
import type { MethodGivesBlock, MethodPartBlock, MethodUpdateValuesBlock } from './methodDiagramFormatBlock'
import { methodLimitedBlock } from './methodDiagramLimitBlock'
import type { ModelDiagramCardItemBlock, ModelDiagramColBlock, ModelDiagramSceneBlock, ModelDiagramVec3Block } from './modelDiagramSceneBlock'
import {
  methodChanceBlock, methodChanceInSumBlock, methodExactBlock, methodLimitsBlock, methodLogFloorBlock, methodMarkBlock, methodNumberBlock, methodPairBlock, methodPartToolsBlock, methodRangeBlock,
  methodRatioTopBlock, methodSpreadBlock,
  methodStepDigitsBlock, methodWordBlock, roleOfAuthorBlock, roleOfChancesBlock,
  type MethodPartContextBlock, type MethodPartKindBlock, type MethodPartSizingBlock, type MethodShapeBlock,
} from './methodDiagramPartsBlock'

type V3 = ModelDiagramVec3Block
type Col = ModelDiagramColBlock
const { CELL, BAR, LINE, MAX_LABEL, fmt, nameOf, wordRows, numbersOf, biggest, peak, roleColour, questionField, originOf } = methodPartToolsBlock
const GRID = 0.95
/** How far apart the two bars stand where a number is drawn beside an earlier one. */
const PAIR = 4.6
const GRID_GAP = 6

/** The two ways every kind here puts a shape or a word into the scene. Labels that belong to the step in focus carry its tag. */
function pen(c: MethodPartContextBlock) {
  const { scene } = c
  const tag = c.framed ? `step:${c.stop}` : 'unframed'
  const slab = (x: number, y: number, z: number, w: number, h: number, d: number, color: Col, opacity = 1, edge: Col = 'rule', edgeOpacity = 0.6, pick?: { stop: string; t?: number }) => {
    scene.slabs.push({ c: [x, y, z], w, h, d, color, opacity, edge, edgeOpacity, ...(pick ? { pick } : {}) })
  }
  const label = (p: V3, cls: string, parts: [string, string][], rank: number, more: Partial<ModelDiagramSceneBlock['labels'][number]> = {}) => {
    scene.labels.push({ p, cls, parts, tag, rank, ...more })
  }
  return { tag, slab, label }
}
type Sized = MethodPartSizingBlock

// ---------------------------------------------------------------- sizes

const sizeOnWords = (_: MethodPartBlock, c: Sized): MethodShapeBlock => ({ w: c.field.w, h: c.field.h })
const sizeQuestion = (_: MethodPartBlock, c: Sized): MethodShapeBlock => { const f = questionField(c); return f ? { w: f.w, h: f.h } : { w: c.field.w, h: 2 * LINE } }
const sizeModel = (): MethodShapeBlock => ({ w: 12, h: 14 })
const sizeUpdate = (part: MethodPartBlock, c: Sized): MethodShapeBlock => { const g = c.values?.parts[part.id] as MethodUpdateValuesBlock | undefined; return { w: 3 * GRID * (g?.before[0].length ?? 8) + 2 * GRID_GAP, h: GRID * (g?.before.length ?? 16) } }
const sizeNumbers = (part: MethodPartBlock, c: Sized): MethodShapeBlock => { const n = part.kind === 'combine' && part.over !== 'words' ? 1 : c.values?.attempts.length ?? 1; return { w: Math.max(6, n * 2 * (part.beside ? PAIR : 2)), h: 9 } }

// ---------------------------------------------------------------- drawing

function drawQuestion(part: MethodPartBlock, cx: number, cy: number, c: MethodPartContextBlock): void {
  const { scene, field, values } = c
  const { slab, label } = pen(c)
  const f = questionField(c)
  scene.labels.push({ p: [cx, cy - (f?.h ?? 2 * LINE) / 2 - 3.2, 0], cls: 'sec', parts: [['nm', nameOf(part)]], tag: '*', rank: 46, mode: 'nudge' })
  if (!f || !values) { slab(cx, cy, 0, field.w, 2 * LINE, 0.4, 'slab', 0.5); return }
  for (const cell of f.cells) {
    const here = c.at.attempt === 0 && c.at.word >= cell.from && c.at.word < cell.to
    slab(cx + cell.x, cy + cell.y + BAR / 2, 0, CELL * 0.8, BAR, 0.5, 'slab', 1, here ? 'fg' : 'muted', here ? 1 : 0.6, { stop: c.stop, t: cell.from })
    const word = methodWordBlock(values.attempts[0].words[cell.from])
    if (f.per === 1) label([cx + cell.x, cy + cell.y - 0.5, 0.3], `word cell ask${here ? ' on' : ''}`, [['', word.length > MAX_LABEL ? `${word.slice(0, MAX_LABEL - 1)}…` : word]], 30, { mode: 'fixed' })
  }
}

/** A text, chances, a pick or a mark: laid out on the words. */
function drawOnWords(part: MethodPartBlock, cx: number, cy: number, c: MethodPartContextBlock): void {
  const { field, values } = c
  const { slab, label } = pen(c)
  if (!values) { slab(cx, cy, 0, field.w, field.h, 0.4, 'slab', 0.5); return }
  const rows = part.kind === 'pick' || part.kind === 'mark' ? wordRows(c, part.id) : null
  const top = part.kind === 'chances' ? values.parts[part.id]?.words as [string, number][][][] | undefined : undefined
  // chances and picks share one scale, 0 to 1; a mark's tallest bar is its own largest
  // a mark drawn beside an earlier one shares its scale, so the two can be compared
  const before = (part.kind === 'mark' || part.kind === 'pick') && part.beside ? wordRows(c, part.beside) : null
  // a bar's height: a chance on a log scale starts at the lowest saved chance of its word, rounded down to a power of ten
  const floor = part.scale === 'log' ? methodLogFloorBlock(part, c) : null
  const origin = originOf(part)
  const tallOf = (v: number) => (floor !== null ? Math.max(0, 1 - Math.log10(v) / floor) : Math.abs(v - origin) / unit)
  const unit = origin ? methodRatioTopBlock(c) || 1 : part.kind === 'mark' && rows ? Math.max(biggest(rows.flat()), biggest(before?.flat() ?? [])) || 1 : 1
  const signed = part.kind === 'mark' && (origin > 0 || Boolean([...(rows ?? []), ...(before ?? [])].some((r) => r.some((x) => x < -1e-9))))
  const tall = rows && part.kind === 'mark' ? rows.flat().map((x) => Math.abs(x - origin)).sort((a, b) => b - a)[Math.min(4, rows.flat().length - 1)] : Infinity
  // an arrow reads as a change, so it is kept for a before and an after
  const joined = part.names ? 'vs' : '→'
  const chance = (p: number) => (floor !== null ? methodExactBlock(p, 2) : methodChanceBlock(p))
  const author = part.kind === 'text' ? roleOfAuthorBlock(part, c) : undefined
  let base = 0
  const starts = values.attempts.map((a) => { const s = base; base += a.words.length; return s })
  for (const cell of field.cells) {
    const a = values.attempts[cell.attempt]
    const x = cx + cell.x, foot = cy + cell.y
    const asked = cell.to <= a.first_marked
    const here = c.at.attempt === cell.attempt && c.at.word >= cell.from && c.at.word < cell.to
    const pick = { stop: c.stop, t: starts[cell.attempt] + (here ? c.at.word : Math.max(cell.from, Math.min(a.first_marked, cell.to - 1))) }
    const w = CELL * 0.8
    // the cell itself: faint for the question, which gets no mark
    if (part.kind === 'text') slab(x, foot + BAR / 2, 0, w, BAR, 0.5, asked ? 'slab' : ['tile', author!, 0.45], 1, here ? 'fg' : 'rule', here ? 1 : 0.6, pick)
    else slab(x, foot + BAR / 2, 0, w, BAR, 0.3, 'slab', asked ? 0.25 : 0.5, here ? 'fg' : 'rule', asked ? 0.2 : here ? 1 : 0.6, pick)
    if (!asked && top) {
      // the whole chance, 1, split: each likely word's share from the bottom, and the rest left clear
      const place = top[cell.attempt]?.[c.at.attempt === cell.attempt && here ? c.at.word - a.first_marked : Math.max(0, cell.from - a.first_marked)] ?? []
      let y = foot
      place.forEach(([, p], n) => { const hh = p * BAR; if (hh > 0.01) slab(x, y + hh / 2, 0.35, w * 0.86, hh, 0.6, ['ex', 'bg', Math.min(0.75, n * 0.18)], 1, 'bg', 0.8); y += hh })
    }
    if (!asked && rows) {
      const v = peak(rows[cell.attempt], cell.from - a.first_marked, cell.to - a.first_marked, origin)
      if (v !== null) {
        const full = signed ? BAR / 2 : BAR, hh = Math.max(0.03, tallOf(v) * full), y0 = signed ? foot + BAR / 2 : foot
        const strength = Math.abs(v - origin) / unit, down = v < origin
        const colour: Col = part.kind === 'pick' ? roleColour(roleOfChancesBlock(part, c)) : down ? ['tile', 'c4', 0.25 + 0.75 * strength] : ['tile', 'c2', 0.25 + 0.75 * strength]
        // beside an earlier mark, the cell is shared: grey on the left is the earlier one
        const was = before ? peak(before[cell.attempt], cell.from - a.first_marked, cell.to - a.first_marked, origin) : null
        if (was !== null) {
          const wh = Math.max(0.03, tallOf(was) * full)
          slab(x - w * 0.22, was < origin ? y0 - wh / 2 : y0 + wh / 2, 0.4, w * 0.4, wh, 0.7, 'muted', 1, 'bg', 0.5)
        }
        slab(was !== null ? x + w * 0.22 : x, down ? y0 - hh / 2 : y0 + hh / 2, 0.4, was !== null ? w * 0.4 : w * 0.86, hh, 0.7, colour, 1, 'bg', 0.5)
        if (here || (Math.abs(v - origin) >= tall && (!origin || v !== origin))) label([x, down ? y0 - hh : y0 + Math.max(hh, was !== null && was > origin ? tallOf(was) * full : 0), 0.9], `pill${here ? ' on' : ''}`, [['', part.kind === 'pick' ? (was !== null ? `${chance(was)} ${joined} ${chance(v)}` : chance(v)) : was !== null ? `${methodMarkBlock(part, was)} ${joined} ${methodMarkBlock(part, v)}` : methodMarkBlock(part, v)]], here ? 60 : 40, { mode: 'nudge', anchor: 'bottom' })
      }
    }
    if (field.per === 1) {
      const word = methodWordBlock(a.words[cell.from])
      label([x, foot - 0.5, 0.3], `word cell${here ? ' on' : ''}${asked ? ' ask' : ''}`, [['', word.length > MAX_LABEL ? `${word.slice(0, MAX_LABEL - 1)}…` : word]], here ? 55 : 30, { mode: 'fixed' })
    }
  }
  values.attempts.forEach((a, k) => {
    if (values.attempts.length > 1) label([cx + field.heads[k].x - 1, cy + field.heads[k].y - BAR / 2, 0], 'sec', [['nm', `Attempt ${k + 1}`], ['', `${fmt(a.words.length - a.first_marked)} words`]], 45, { mode: 'nudge' })
    if (part.kind === 'text') label([cx + field.ends[k].x + 2, cy + field.ends[k].y + BAR / 2, 0], a.ended === 'cut_off' ? 'or' : 'ex', [['', a.ended === 'cut_off' ? 'cut off at the limit' : 'stopped by itself']], 48, { mode: 'nudge' })
  })
  const pair = part.names ?? ['before', 'after']
  if (before || floor !== null || origin) label([cx, cy - field.h / 2 - 2.6, 0], '', [['', [before ? `grey is ${pair[0]}, the colour is ${pair[1]}` : '', floor !== null ? `log scale: no bar is ${methodExactBlock(10 ** floor, 1)}, a full bar is 1` : '', origin ? 'a bar starts at 1: red is above it, blue is below · every ratio is drawn on one scale' : ''].filter(Boolean).join(' · ')]], 34, { mode: 'nudge' })
  if (part.kind === 'text' && values.attempts[0].first_marked > 0) {
    label([cx, cy - field.h / 2 - (field.per > 1 ? 2.6 : 2.2), 0], '', [['nm', 'the pale boxes are the question, read but not marked'], ['', `the coloured ones are what the ${part.by} wrote`]], 52, { mode: 'nudge' })
  }
  if (field.per > 1) label([cx, cy - field.h / 2 - 0.8, 0], '', [['', `each cell is ${field.per} words${rows ? `, and shows the ${origin ? 'one furthest from 1' : 'largest of them'}` : ''}`]], 35, { mode: 'nudge' })
}

function drawModel(part: MethodPartBlock, cx: number, cy: number, c: MethodPartContextBlock): void {
  const { scene } = c
  const { slab } = pen(c)
  const size = sizeModel()
  slab(cx, cy, 0, size.w, size.h, 6, part.closed ? ['slab', roleColour(part.role), 0.6] : ['slab', roleColour(part.role), 0.18], 1, roleColour(part.role), 1)
  scene.labels.push({ p: [cx, cy - size.h / 2 - 4, 0], cls: 'sec', parts: [['nm', part.model ?? nameOf(part)], ['', `the ${part.role}${part.in.length > 1 ? ', after' : part.closed ? ', closed' : ''}`], ...(part.setting ? [['', part.setting] as [string, string]] : [])], tag: '*', rank: 46, /* beside another step, it makes way for that step's own labels */ mode: c.aside ? 'nudge' : 'fixed' })
}

function drawUpdate(part: MethodPartBlock, cx: number, cy: number, c: MethodPartContextBlock): void {
  const { scene, values } = c
  const { slab, label } = pen(c)
  const u = values?.parts[part.id] as MethodUpdateValuesBlock | undefined
  const size = sizeUpdate(part, c)
  if (!u) { slab(cx, cy, 0, size.w, size.h, 0.4, 'slab', 0.5); return }
  const nR = u.before.length, nC = u.before[0].length, gw = nC * GRID
  const step = gw + GRID_GAP
  const weightTop = Math.max(biggest(u.before.flat()), biggest(u.after.flat())) || 1
  const grids: [string, number[][], number, string][] = [
    ['before', u.before, weightTop, 'Before'],
    ['slope', u.slope, biggest(u.slope.flat()) || 1, 'Slope'],
    ['after', u.after, weightTop, 'After'],
  ]
  const at = [Math.floor(c.cell / nC), c.cell % nC]
  const sum = methodStepDigitsBlock(u.before[at[0]]?.[at[1]] ?? 0, u.slope[at[0]]?.[at[1]] ?? 0, u.after[at[0]]?.[at[1]] ?? 0, part.step === 'plain' ? (part.direction === 'up' ? 1 : -1) * (u.rate ?? 0) : 0)
  grids.forEach(([key, rows, unit, title], n) => {
    const gx = cx + (n - 1) * step
    const heights: number[] = [], colors: Col[] = []
    rows.forEach((r, i) => r.forEach((x, j) => {
      const s = Math.abs(x) / unit, on = i * nC + j === c.cell
      heights.push(0.3 + 1.2 * s); colors.push(on && c.focus ? 'neuron' : ['tile', x < 0 ? 'c4' : 'c2', 0.15 + 0.85 * s])
    }))
    scene.grids.push({ key: `${part.id}:${key}`, cx: gx, cy, p: GRID, nR, nC, w: gw, h: nR * GRID, heights, colors, pick: { stop: c.stop, cells: true } })
    label([gx, cy + size.h / 2 + 0.5, 0], '', [['nm', title], ['', key === 'slope' ? 'its own scale' : `${nR} x ${nC} of ${fmt(u.shape[0])} x ${fmt(u.shape[1])}`]], 50, { mode: 'nudge', anchor: 'bottom' })
    const row = Math.floor(c.cell / nC), col = c.cell % nC
    if (c.focus && rows[row]?.[col] !== undefined) label([gx, cy - size.h / 2 - 0.9, 0], 'pill on', [['', key === 'slope' ? methodExactBlock(rows[row][col], sum.slope) : rows[row][col].toFixed(sum.weight)]], 60, { mode: 'fixed' })
  })
  label([cx - step / 2, cy, 0], 'pu', [['nm', part.step === 'plain' && u.rate !== undefined ? `${part.direction === 'up' ? '+' : '−'} ${u.rate} x` : 'then']], 50, { mode: 'fixed' })
  label([cx + step / 2, cy, 0], 'pu', [['nm', '=']], 50, { mode: 'fixed' })
}

/** One number for each attempt, or one number: a verdict, a standing, a share, a combine. */
function drawNumbers(part: MethodPartBlock, cx: number, cy: number, c: MethodPartContextBlock): void {
  const { scene, values } = c
  const { tag, slab, label } = pen(c)
  const xs = numbersOf(c, part.id)
  const size = sizeNumbers(part, c)
  if (!xs) { slab(cx, cy, 0, size.w, size.h, 0.4, 'slab', 0.5); return }
  // beside an earlier part, each attempt has two bars: the earlier number, in grey, then this one
  const olds = part.beside ? numbersOf(c, part.beside) : null
  const unit = Math.max(biggest(xs), biggest(olds ?? [])) || 1, signed = [...xs, ...(olds ?? [])].some((x) => x < 0), full = signed ? size.h / 2 - 0.5 : size.h - 1
  const y0 = signed ? cy : cy - size.h / 2
  const bars = xs.flatMap((x, k) => (olds ? [{ x: olds[k], k, old: true }, { x, k, old: false }] : [{ x, k, old: false }]))
  const divided = !olds && (part.kind === 'share' || (part.kind === 'combine' && part.over === 'words' && part.how === 'mean'))
  bars.forEach(({ x, k, old }, n) => {
    const px = cx + (n - (bars.length - 1) / 2) * (olds ? PAIR : 4), hh = Math.max(0.06, (Math.abs(x) / unit) * full)
    slab(px, cy, 0, 2.6, size.h, 0.3, 'slab', 0.5)
    slab(px, x < 0 ? y0 - hh / 2 : y0 + hh / 2, 0.4, 2.1, hh, 1.2, old ? 'muted' : x < 0 ? 'c4' : part.kind === 'verdict' ? 'bar' : 'c2', 1, 'bg', 0.5)
    scene.labels.push({ p: [px, x < 0 ? y0 - hh - 1.1 : y0 + hh, 1], cls: 'pill on', parts: [['', methodNumberBlock(x)]], tag: bars.length > 2 ? tag : '*', rank: 44, mode: 'nudge', anchor: 'bottom' })
    if (olds && xs.length === 1) label([px, cy - size.h / 2 - 0.8, 0], 'word', [['', (part.names ?? ['before', 'after'])[old ? 0 : 1]]], 40, { mode: 'fixed' })
    // with several attempts, one name under each attempt's bar, or under the middle of its pair
    else if (xs.length > 1 && !old) {
      const mid = olds ? px - PAIR / 2 : px
      label([mid, cy - size.h / 2 - 0.8, 0], 'word', [['', `attempt ${k + 1}`]], 40, { mode: 'fixed' })
      // where the number was divided by the attempt's length, the length stands under it
      if (divided) label([mid, cy - size.h / 2 - 1.7, 0], 'word', [['', `÷ ${fmt(values!.attempts[k].words.length - values!.attempts[k].first_marked)} words`]], 39, { mode: 'fixed' })
    }
  })
  if (olds && xs.length > 1) label([cx, cy - size.h / 2 - 2.4, 0], '', [['', `grey is ${(part.names ?? ['before', 'after'])[0]}, the colour is ${(part.names ?? ['before', 'after'])[1]}`]], 38, { mode: 'nudge' })
}

// ---------------------------------------------------------------- the words beside the drawing

type Card = ModelDiagramCardItemBlock[]
/** The word in use, as the cards name it. */
function spot(c: MethodPartContextBlock) {
  const values = c.values!
  const a = values.attempts[c.at.attempt], j = c.at.word - a.first_marked
  const word = methodWordBlock(a.words[c.at.word])
  const which = values.attempts.length > 1 ? `Attempt ${c.at.attempt + 1}, word` : 'Word'
  return { a, j, word, which }
}

function cardModel(part: MethodPartBlock, c: MethodPartContextBlock): Card {
  const out: Card = [], { values } = c
  if (part.page) out.push({ t: 'link', text: `Open ${part.model ?? 'the model'}’s own page`, model: part.page })
  const m = values?.models[part.role ?? '']
  if (m) out.push({ t: 'sizes', lines: [`${m.model}${m.revision ? ` · revision ${m.revision.slice(0, 7)}` : ''}`] })
  return out
}
function cardText(_: MethodPartBlock, c: MethodPartContextBlock): Card {
  const out: Card = [], { values } = c
  if (!values) return out
  const asked = values.attempts[0].first_marked
  out.push({ t: 'sizes', lines: values.attempts.map((x, k) => `${values.attempts.length > 1 ? `attempt ${k + 1}: ` : ''}${fmt(x.words.length)} words in all · the first ${fmt(asked)} are the question and get no mark · ${fmt(x.words.length - x.first_marked)} do · it ${x.ended === 'stopped' ? 'stopped by itself' : 'was cut off at the limit'}`) })
  out.push({ t: 'note', text: 'A word here is a token: a word, or a piece of one. The sign ↵ is a line break, and “end” is the mark that says the text is over.' })
  return out
}
function cardChances(part: MethodPartBlock, c: MethodPartContextBlock): Card {
  const out: Card = [], { values } = c
  if (!values) return out
  const { a, j, word, which } = spot(c)
  if (j < 0) return out
  const place = (values.parts[part.id].words as [string, number][][][])[c.at.attempt]?.[j] ?? []
  out.push({ t: 'h3', text: `${which} ${c.at.word + 1}: the likeliest words here` })
  out.push({ t: 'table', cls: 'pc', rows: [{ cells: ['word', 'chance'] }, ...place.map(([w, p]) => ({ cells: [methodWordBlock(w), methodChanceBlock(p)], on: w === a.words[c.at.word] }))] })
  out.push({ t: 'note', text: `The word in the text is “${word}”${place.some(([w]) => w === a.words[c.at.word]) ? '' : `, which is not among these ${place.length}`}. The clear part of each bar is every other word together.` })
  return out
}
function cardPickMark(part: MethodPartBlock, c: MethodPartContextBlock): Card {
  const out: Card = [], { values } = c
  if (!values) return out
  const { j, word, which } = spot(c)
  if (j < 0) return out
  const rows = wordRows(c, part.id)!
  const v = rows[c.at.attempt][j]
  const old = part.beside ? wordRows(c, part.beside) : null
  const pair = part.names ?? ['before', 'after']
  if (part.kind === 'pick') {
    const rank = values.parts[part.id].rank?.[c.at.attempt]?.[j]
    out.push({ t: 'h3', text: `${which} ${c.at.word + 1}: “${part.word ? methodWordBlock(part.word) : word}”` })
    const chance = (p: number) => (part.scale === 'log' ? methodExactBlock(p, 3) : methodChanceBlock(p))
    out.push({ t: 'formula', text: old ? `${pair[0]}: ${chance(old[c.at.attempt][j])};  ${pair[1]}: ${chance(v)}` : `chance = ${chance(v)}${rank ? `, number ${fmt(rank)} on its list` : ''}` })
    return out
  }
  out.push({ t: 'h3', text: `${which} ${c.at.word + 1}: “${word}”` })
  const from = part.in.map((id) => wordRows(c, id)?.[c.at.attempt]?.[j])
  if (part.rule === 'surprise') out.push({ t: 'formula', text: `mark = −ln(chance) = −ln(${methodChanceInSumBlock(from[0]!)}) = ${methodNumberBlock(v)}` })
  else if (part.rule === 'log') out.push({ t: 'formula', text: `mark = ln(chance) = ln(${methodChanceInSumBlock(from[0]!)}) = ${methodNumberBlock(v)}` })
  else if (part.rule === 'log_ratio') out.push({ t: 'formula', text: `mark = ln(${methodChanceInSumBlock(from[0]!)}) − ln(${methodChanceInSumBlock(from[1]!)}) = ${methodNumberBlock(v)}` })
  else if (part.rule === 'product' || part.rule === 'scale') out.push({ t: 'formula', text: `mark = a x b = ${methodNumberBlock(v)}` })
  else if (part.rule === 'minus') out.push({ t: 'formula', text: `mark = a − m = ${methodNumberBlock(v)}` })
  else if (part.rule === 'ratio') out.push({ t: 'formula', text: `mark = p ÷ q = ${methodMarkBlock(part, v)}` })
  else if (part.rule === 'limited') out.push({ t: 'formula', text: `mark = the smaller of r x a and c x a = ${methodNumberBlock(v)}` })
  else out.push({ t: 'formula', text: `mark = ${methodNumberBlock(v)}` })
  if (old) {
    const pairs = rows.flatMap((r, k) => r.map((x, n) => x - old[k][n]))
    out.push({ t: 'sizes', lines: [`this word: ${methodMarkBlock(part, old[c.at.attempt][j])} ${pair[0]}, ${methodMarkBlock(part, v)} ${pair[1]}`, part.names ? `${fmt(pairs.filter((d) => d < 0).length)} are lower for ${pair[1]} than for ${pair[0]}, ${fmt(pairs.filter((d) => d > 0).length)} are higher` : `${fmt(pairs.filter((d) => d < 0).length)} marks went down, ${fmt(pairs.filter((d) => d > 0).length)} went up`] })
  } else if (part.rule !== 'given' && part.rule !== 'ratio') out.push({ t: 'sizes', lines: methodSpreadBlock(rows.flat()) })
  if (part.rule === 'given' || part.rule === 'ratio' || part.rule === 'minus') out.push({ t: 'sizes', lines: methodRangeBlock(rows.flat(), (x) => methodMarkBlock(part, x), originOf(part)) })
  if (part.rule === 'limited') {
    const [r, m] = part.in.map((id) => wordRows(c, id)!)
    const all = r.flatMap((xs, k) => xs.map((x, n) => methodLimitedBlock(x, m[k][n], part.limit!)))
    const [low, high] = methodLimitsBlock(part.limit!)
    out.push({ t: 'sizes', lines: [
      `${fmt(all.filter((x) => x.outside).length)} of the ${fmt(all.length)} words have a ratio past the limit, below ${low} or above ${high}`,
      `for ${fmt(all.filter((x) => x.held).length)} of those, the limit is what counts, so this number does not change if the ratio moves a little`,
    ] })
  }
  return out
}
function cardUpdate(part: MethodPartBlock, c: MethodPartContextBlock): Card {
  const out: Card = [], { values } = c
  if (!values) return out
  const u = values.parts[part.id] as unknown as MethodUpdateValuesBlock
  const nC = u.before[0].length, r = Math.floor(c.cell / nC), k = c.cell % nC
  out.push({ t: 'h3', text: `Row ${r + 1}, column ${k + 1} of ${u.weight}` })
  const b = u.before[r]?.[k], s = u.slope[r]?.[k], f = u.after[r]?.[k]
  if (b !== undefined) {
    const d = methodStepDigitsBlock(b, s, f, part.step === 'plain' ? (part.direction === 'up' ? 1 : -1) * (u.rate ?? 0) : 0)
    const said = methodExactBlock(s, d.slope)
    out.push({ t: 'formula', text: part.step === 'plain' ? `${b.toFixed(d.weight)} ${part.direction === 'up' ? '+' : '−'} ${u.rate} x ${s < 0 ? `(${said})` : said} = ${f.toFixed(d.weight)}` : `${b.toFixed(d.weight)} → ${f.toFixed(d.weight)}` })
  }
  const lines = [`drawn: ${u.before.length} x ${nC} of this weight’s ${fmt(u.shape[0])} x ${fmt(u.shape[1])} numbers`]
  if (u.weights_changed) lines.push(`the step was taken on all ${fmt(u.weights_changed)} of the student’s weights`)
  if (u.result) lines.push(`the same text, read again after the step: ${methodPairBlock(u.result.before, u.result.after).join(' before, ')} after`)
  out.push({ t: 'sizes', lines })
  return out
}
function cardNumbers(part: MethodPartBlock, c: MethodPartContextBlock): Card {
  const out: Card = [], { values } = c
  if (!values) return out
  const xs = numbersOf(c, part.id)
  if (xs && part.kind === 'combine') {
    const words = values.attempts.map((x) => x.words.length - x.first_marked)
    const n = part.over === 'words' ? words : [part.over === 'all_words' ? words.reduce((s, x) => s + x, 0) : values.attempts.length]
    out.push({ t: 'formula', text: xs.map((x, k) => `${part.how === 'mean' ? `sum ÷ ${fmt(n[k])}` : `sum of ${fmt(n[k])}`} = ${methodNumberBlock(x)}`).join(';  ') })
  } else if (xs && part.kind === 'standing') {
    const from = numbersOf(c, part.in[0])
    if (from) { const m = from.reduce((s, x) => s + x, 0) / from.length; out.push({ t: 'formula', text: `(score − ${methodNumberBlock(m)}) ÷ spread` }, { t: 'sizes', lines: from.map((x, k) => `attempt ${k + 1}: ${methodNumberBlock(x)} gives ${methodNumberBlock(xs[k])}`) }) }
  } else if (xs && part.kind === 'share') {
    const from = numbersOf(c, part.in[0])
    if (from) out.push({ t: 'formula', text: 'number ÷ words' }, { t: 'sizes', lines: from.map((x, k) => `attempt ${k + 1}: ${methodNumberBlock(x)} ÷ ${fmt(values.attempts[k].words.length - values.attempts[k].first_marked)} words = ${methodNumberBlock(xs[k])} on each word`) })
  } else if (xs && part.kind === 'verdict') {
    out.push({ t: 'formula', text: (part.terms ?? []).map((t) => [methodNumberBlock(t.times), ...t.of.map((x) => x.replace(/_/g, ' '))].join(' x ')).join(' + ') })
    const inputs = values.parts[part.id].inputs ?? {}
    out.push({ t: 'sizes', lines: xs.map((x, k) => `attempt ${k + 1}: ${methodNumberBlock(x)}${Object.keys(inputs).length ? ` (${Object.entries(inputs).map(([n, v]) => `${n.replace(/_/g, ' ')} ${methodNumberBlock(v[k])}`).join(', ')})` : ''}`) })
  }
  return out
}

/** A part's words from the largest number down, for the numbers panel; null for a part without a number per word. */
function tablePickMark(part: MethodPartBlock, c: MethodPartContextBlock): Card | null {
  if (!c.values) return null
  const rows = wordRows(c, part.id)
  if (!rows) return null
  const list = rows.flatMap((r, k) => r.map((v, j) => ({ v, k, j })))
  const origin = originOf(part)
  // a low chance is what stands out in a pick; a large mark is what stands out in a mark
  list.sort((x, y) => (part.kind === 'pick' ? x.v - y.v : Math.abs(y.v - origin) - Math.abs(x.v - origin)))
  const many = c.values.attempts.length > 1
  const most = biggest(list.map((x) => x.v - origin)) || 1
  return [
    { t: 'h3', text: part.kind === 'pick' ? 'Every word, the least likely first' : `Every word, the ${origin ? 'one furthest from 1' : 'largest mark'} first` },
    { t: 'table', cls: 'pc', rows: [
      { cells: [...(many ? ['attempt'] : []), 'place', 'word', part.kind === 'pick' ? 'chance' : 'mark'] },
      ...list.slice(0, 200).map(({ v, k, j }) => {
        const a = c.values!.attempts[k], at = a.first_marked + j
        const cells = [...(many ? [String(k + 1)] : []), String(at + 1), methodWordBlock(a.words[at]), part.kind === 'pick' ? methodChanceBlock(v) : methodMarkBlock(part, v)]
        return { cells, on: k === c.at.attempt && at === c.at.word, shade: part.kind === 'mark' ? cells.map((_, n) => (n === cells.length - 1 ? Math.abs(v - origin) / most : 0)) : undefined }
      }),
    ] },
  ]
}

// ---------------------------------------------------------------- what each kind gives and reads

type G = MethodGivesBlock
/** null when `gives` is exactly one of the wanted lists: each place has to give one of the things named for it. */
const only = (gives: G[], ...want: G[][]) => (gives.length === want.length && want.every((w, i) => w.includes(gives[i])) ? null : undefined)
const numbers = { size: sizeNumbers, draw: drawNumbers, card: cardNumbers }
const onWords = { size: sizeOnWords, draw: drawOnWords }

export const METHOD_WORD_KINDS_BLOCK = {
  question: { gives: () => 'question', reads: (_, gives, said) => (gives.length ? `a question is given, not worked out; ${said}` : null), size: sizeQuestion, draw: drawQuestion, card: () => [] },
  text: { ...onWords, gives: () => 'text', reads: (_, gives, said) => (!gives.length || only(gives, ['writer']) === null ? null : `a text is written, not worked out: it reads nothing, or the closed model that wrote it; ${said}`), card: cardText },
  model: {
    gives: (part) => (part.closed ? 'writer' : 'model'),
    reads: (part, gives, said) => {
      if (part.closed) return only(gives, ['question']) === null ? null : `a closed model reads the question; ${said}`
      return only(gives, ['text']) === null || only(gives, ['text'], ['weights']) === null ? null : `a model reads one text, and may read it with the weights an update made; ${said}`
    },
    size: sizeModel, draw: drawModel, card: cardModel,
  },
  chances: { ...onWords, gives: () => 'chances', reads: (_, gives, said) => (only(gives, ['model']) === null ? null : `chances come from one model; ${said}`), card: cardChances, legend: () => [['Chances ', 'a full bar is 1; each colour is one likely word']] },
  pick: { ...onWords, gives: () => 'words', reads: (_, gives, said) => (only(gives, ['chances', 'model'], ['text']) === null ? null : `a pick reads chances (or a model, when its likeliest words are not shown) and the text, in that order; ${said}`), card: cardPickMark, table: tablePickMark },
  mark: {
    ...onWords, gives: () => 'words',
    reads: (part, gives, said) => {
      if (part.rule === 'surprise' || part.rule === 'log') return only(gives, ['words']) === null ? null : `a ${part.rule} mark reads one pick; ${said}`
      if (part.rule === 'product') return only(gives, ['words'], ['words']) === null ? null : `a product reads two numbers per word; ${said}`
      if (part.rule === 'log_ratio') return only(gives, ['words'], ['words']) === null ? null : `a log-ratio mark reads two picks; ${said}`
      if (part.rule === 'scale') return only(gives, ['words'], ['attempts']) === null ? null : `a scaled mark reads a number per word and a number per attempt; ${said}`
      if (part.rule === 'minus') return only(gives, ['attempts'], ['words']) === null ? null : `a minus mark reads a number per attempt and a number per word, in that order; ${said}`
      if (part.rule === 'ratio') return only(gives, ['words'], ['words']) === null ? null : `a ratio mark reads two picks; ${said}`
      if (part.rule === 'limited') return only(gives, ['words'], ['words']) === null ? null : `a limited mark reads a ratio mark and a number per word, in that order; ${said}`
      return gives.length ? null : 'a given mark names what it was worked out from'
    },
    card: cardPickMark, table: tablePickMark, legend: (part) => [['Marks ', 'the tallest bar is the largest mark; red is above 0, blue is below'], ...(part.rule === 'ratio' ? [['Ratios ', 'a bar starts at 1; red is above it, blue is below, all on one scale'] as [string, string]] : [])],
  },
  verdict: { ...numbers, gives: () => 'attempts', reads: (_, gives, said) => (only(gives, ['text']) === null ? null : `a verdict reads the text; ${said}`) },
  standing: { ...numbers, gives: () => 'attempts', reads: (_, gives, said) => (only(gives, ['attempts']) === null ? null : `a standing reads one number per attempt; ${said}`) },
  share: { ...numbers, gives: () => 'attempts', reads: (_, gives, said) => (only(gives, ['attempts']) === null ? null : `a share divides one number per attempt by that attempt's words; ${said}`) },
  combine: { ...numbers, gives: (part) => (part.over === 'words' ? 'attempts' : 'one'), reads: (part, gives, said) => (only(gives, [part.over === 'attempts' ? 'attempts' : 'words']) === null ? null : `a combine over ${part.over} reads one number per ${part.over === 'attempts' ? 'attempt' : 'word'}; ${said}`) },
  update: { gives: () => 'weights', reads: (_, gives, said) => (gives.length === 1 && (gives[0] === 'one' || gives[0] === 'attempts') ? null : `an update reads the final number; ${said}`), size: sizeUpdate, draw: drawUpdate, card: cardUpdate, legend: () => [['Weights ', 'the stronger the colour, the further from 0; red is above, blue is below']] },
} satisfies Record<string, MethodPartKindBlock>
