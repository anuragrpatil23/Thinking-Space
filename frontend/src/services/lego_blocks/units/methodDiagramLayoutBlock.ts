// The layout engine for method diagrams: a checked method (and the numbers of
// one run, once they are in) goes in, and the same plain scene the model
// layout makes comes out, so the one renderer and the one mount draw both.
// It only decides where each part stands and which lines join them; what a
// part looks like is methodDiagramPartsBlock's. Parts run left to right in the
// order they are listed, wrap to a new row when a row is full, and are joined
// to the parts they read. Pure.
import { methodLimitedBlock, type MethodPartBlock, type MethodSpec, type MethodValues } from './methodDiagramFormatBlock'
import type {
  ModelDiagramCardItemBlock, ModelDiagramFrameBlock, ModelDiagramSceneBlock, ModelDiagramStopBlock, ModelDiagramVec3Block,
} from './modelDiagramLayoutBlock'
import { methodEquationBlock } from './methodDiagramEquationBlock'
import {
  drawMethodPartBlock, methodFieldBlock, methodPartCardBlock, methodPartSizeBlock, methodPartTableBlock, type MethodPartContextBlock,
} from './methodDiagramPartsBlock'

type V3 = ModelDiagramVec3Block

export interface MethodDiagramStateBlock {
  focus: string | null
  /** The word in use, counted through every attempt's words. */
  t: number
  /** The chosen weight, per update. */
  sel: Record<string, number>
  open?: string | null
}

/** The widest a row of parts gets, the space between parts, and the space between rows (titles and joining lines run in it). */
const ROW_WIDTH = 230
const GAP_X = 16
const GAP_Y = 22
/** A drawing taller than this gets wider rows, so the whole of it stays large enough to read. */
const MOST_TALL = 440
/** Extra space on each side of a model: its name is wider than its box. */
const MODEL_ROOM = 14
/** The loop's line: how far it runs outside the parts, the room for its words beside it, and its dashes. */
const LOOP_OUT = 14
const LOOP_WORDS = 50
/** A taller drawing is shown smaller, so its words need more of its own room: this much of its height, if that is more. */
const LOOP_WORDS_TALL = 0.26
const DASH = 2.6
const DASH_GAP = 1.7

/** Short lines of words, for a label that has to stay narrow. */
function wrap(text: string, most = 20): string[] {
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const last = lines[lines.length - 1]
    if (last !== undefined && last.length + word.length < most) lines[lines.length - 1] = `${last} ${word}`
    else lines.push(word)
  }
  return lines
}

const nameOf = (p: MethodPartBlock) => p.name ?? p.id

export function methodDiagramStopsBlock(spec: MethodSpec): { id: string; opId: string; part: string; specStep: number }[] {
  return spec.steps.map((s, n) => ({ id: s.id, opId: s.id, part: '', specStep: n + 1 }))
}

/** The word to start on: the one a limit changes most, in the first part where a limit counts, or else the one with the largest mark. So the first thing shown is something to see. */
export function methodStartWordBlock(spec: MethodSpec, values: MethodValues): number {
  // a given mark may be about anything, so one that is worked out comes first
  const mark = spec.parts.find((p) => p.kind === 'mark' && p.rule !== 'given') ?? spec.parts.find((p) => p.kind === 'mark')
  const wordsOf = (id: string | undefined) => (id ? values.parts[id]?.words as number[][] | undefined : undefined)
  // how much the limit takes off each word's number: 0 unless the limit is what counts
  const taken = spec.parts.filter((p) => p.rule === 'limited').map((p) => {
    const [ratio, number] = p.in.map(wordsOf)
    return ratio?.map((r, k) => r.map((x, j) => { const y = number?.[k]?.[j] ?? 0, l = methodLimitedBlock(x, y, p.limit!); return l.held ? x * y - l.mark : 0 }))
  })
  const rows = taken.find((r) => r?.some((xs) => xs.some((x) => x > 0))) ?? wordsOf(mark?.id)
  let best = -1, at = values.attempts[0].first_marked, base = 0
  values.attempts.forEach((a, k) => {
    rows?.[k]?.forEach((v, j) => { if (Math.abs(v) > best) { best = Math.abs(v); at = base + a.first_marked + j } })
    base += a.words.length
  })
  return at
}

export function layoutMethodDiagramBlock(spec: MethodSpec, values: MethodValues | null, state: MethodDiagramStateBlock): ModelDiagramSceneBlock {
  const parts = new Map(spec.parts.map((p) => [p.id, p]))
  // Before the numbers are in, the parts stand in the size of an ordinary text.
  const field = methodFieldBlock(values?.attempts ?? [{ id: '', words: new Array(176).fill(''), first_marked: 0, ended: 'stopped' }])
  const focus = state.focus && spec.steps.some((s) => s.id === state.focus) ? state.focus : null
  // the step each part is shown in
  const stepOf = new Map(spec.steps.flatMap((s, n) => [s.id, ...(s.with ?? [])].map((id) => [id, n] as [string, number])))
  const stopOf = (id: string) => spec.steps[stepOf.get(id)!].id

  // ---- where each part stands
  const boxes = new Map<string, { x: number; y: number; w: number; h: number; row: number }>()
  let rows: { ids: string[]; h: number }[] = []
  for (let wide = ROW_WIDTH; ; wide *= 1.2) {
    rows = []
    let x = 0
    for (const p of spec.parts) {
      const s = methodPartSizeBlock(p, { values, field })
      const room = p.kind === 'model' ? MODEL_ROOM : 0
      if (!rows.length || (x > 0 && x + s.w + 2 * room > wide)) { rows.push({ ids: [], h: 0 }); x = 0 }
      const row = rows[rows.length - 1]
      boxes.set(p.id, { x: x + room + s.w / 2, y: 0, w: s.w, h: s.h, row: rows.length - 1 })
      row.ids.push(p.id); row.h = Math.max(row.h, s.h); x += s.w + 2 * room + GAP_X
    }
    if (rows.length === 1 || rows.reduce((sum, r) => sum + r.h + GAP_Y, -GAP_Y) <= MOST_TALL) break
  }
  const rowY: number[] = []
  rows.forEach((r, n) => { rowY.push(n ? rowY[n - 1] - rows[n - 1].h / 2 - GAP_Y - r.h / 2 : 0); for (const id of r.ids) boxes.get(id)!.y = rowY[n] })

  // A step frames its own part, and any part it shows along with it that stands next to that and is small. A second
  // field of words would halve the size of both, so the others keep their shapes outside the view.
  const framed = new Set(spec.steps.flatMap((s) => {
    const at = spec.parts.findIndex((p) => p.id === s.id)
    const near = [spec.parts[at - 1], spec.parts[at + 1]].filter((p) => p && s.with?.includes(p.id) && boxes.get(p.id)!.row === boxes.get(s.id)!.row && boxes.get(p.id)!.w < field.w / 2)
    return [s.id, ...near.map((p) => p.id)]
  }))

  const scene: ModelDiagramSceneBlock = {
    stops: [], strip: [], all: { cx: 0, cy: 0, hw: 1, hh: 1 }, grids: [], slabs: [], rods: [], lines: [], sprites: [], dots: [], labels: [],
    what: [], weights: [], at: null, tokens: [], batch: 1, passes: null, legend: legendOf(spec), dense: false, heads: null, examples: null, open: null,
  }

  // ---- the word in use
  const total = values?.attempts.reduce((s, a) => s + a.words.length, 0) ?? 0
  let t = Math.max(0, Math.min(state.t, total - 1)), attempt = 0
  while (values && t >= values.attempts[attempt].words.length) t -= values.attempts[attempt++].words.length
  const context = (p: MethodPartBlock): MethodPartContextBlock => {
    const grid = values?.parts[p.id]?.before
    return { values, field, parts, scene, at: { attempt, word: t }, cell: Math.max(0, Math.min(state.sel[p.id] ?? 0, (grid ? grid.length * grid[0].length : 1) - 1)), focus: stopOf(p.id) === focus, aside: !!focus && stopOf(p.id) !== focus, stop: stopOf(p.id), framed: framed.has(p.id) }
  }

  // ---- the lines that join each part to what it reads
  const paths = new Map<string, [V3, V3][]>()
  let over = 0
  // a line to a row further down runs beside the rows between, never through them
  const channel = Math.max(...[...boxes.values()].map((b) => b.x + b.w / 2)) + 5
  let farRight = channel - 5
  for (const p of spec.parts) {
    const to = boxes.get(p.id)!
    const mine: [V3, V3][] = []
    p.in.forEach((id, k) => {
      const from = boxes.get(id)!
      // several lines into one part arrive one above another
      const inY = to.y + (p.in.length > 1 ? ((p.in.length - 1) / 2 - k) * 3 : 0)
      const a: V3 = [from.x + from.w / 2 + 0.6, from.y, 0], b: V3 = [to.x - to.w / 2 - 0.6, inY, 0]
      const route: V3[] = [a]
      const next = from.row === to.row && rows[from.row].ids.indexOf(p.id) === rows[from.row].ids.indexOf(id) + 1
      if (next) { if (a[1] !== b[1]) route.push([(a[0] + b[0]) / 2, a[1], 0], [(a[0] + b[0]) / 2, b[1], 0]) } else {
        // past other parts in the same row, over the top of them; to a later row, through the space above it
        const lane = (over++ % 4) * 1.3
        const y = rowY[to.row] + rows[to.row].h / 2 + (from.row === to.row ? 5 : 10) + lane
        const out = a[0] + 2 + lane
        if (to.row > from.row + 1) {
          const below = rowY[from.row + 1] + rows[from.row + 1].h / 2 + 10 + lane, side = channel + lane
          route.push([out, a[1], 0], [out, below, 0], [side, below, 0], [side, y, 0])
          farRight = Math.max(farRight, side)
        } else route.push([out, a[1], 0], [out, y, 0])
        // the last turn stands clear of the attempts' names, which are just left of the words
        const turn = b[0] - ((values?.attempts.length ?? 1) > 1 && to.w === field.w ? 5 : 2) - lane
        route.push([turn, y, 0], [turn, b[1], 0])
      }
      route.push(b)
      for (let n = 0; n + 1 < route.length; n++) mine.push([route[n], route[n + 1]])
    })
    paths.set(p.id, mine)
    for (const [a, b] of mine) scene.rods.push({ a, b, r: 0.1, color: stopOf(p.id) === focus ? 'neuron' : ['muted', 'bg', 0.35], opacity: 1 })
    if (mine.length) scene.dots.push({ p: mine[mine.length - 1][1], r: 0.32, color: stopOf(p.id) === focus ? 'neuron' : 'muted' })
  }

  // ---- the parts, their titles and their stops
  for (const p of spec.parts) {
    const b = boxes.get(p.id)!, n = stepOf.get(p.id)!, chip = spec.steps[n].name ?? nameOf(p)
    drawMethodPartBlock(p, b.x, b.y, context(p))
    // a step that shows several parts has its title over its own part; each of the others has its name
    if (spec.steps[n].id !== p.id) { if (framed.has(p.id)) scene.labels.push({ p: [b.x, b.y + b.h / 2 + 2.6, 0], cls: 'sec', parts: [['nm', nameOf(p)]], tag: `step:${spec.steps[n].id}`, rank: 47, mode: 'nudge', anchor: 'bottom' }); continue }
    scene.labels.push({ p: [b.x, b.y + b.h / 2 + 2.6, 0], cls: 'ttl', parts: [['', `${n + 1}. ${chip}`]], tag: '*', stop: p.id, rank: 80, mode: 'slide', short: String(n + 1), anchor: 'bottom' })
  }
  for (const [n, s] of spec.steps.entries()) {
    const p = parts.get(s.id)!, b = boxes.get(s.id)!
    const mine = [s.id, ...(s.with ?? [])].filter((id) => framed.has(id)).map((id) => boxes.get(id)!)
    const [l, r, lo, hi] = [Math.min(...mine.map((m) => m.x - m.w / 2)), Math.max(...mine.map((m) => m.x + m.w / 2)), Math.min(...mine.map((m) => m.y - m.h / 2)), Math.max(...mine.map((m) => m.y + m.h / 2))]
    const frame: ModelDiagramFrameBlock = { cx: (l + r) / 2, cy: (lo + hi) / 2 + 0.6, hw: Math.max(13, (r - l) / 2 + 3), hh: Math.max(9, (hi - lo) / 2 + 4) }
    // the sum written out sits in the top left corner, so the parts stand lower, clear of it
    if (methodEquationBlock(p, context(p)).length) { const room = frame.hh * 0.3; frame.hh += room; frame.cy += room }
    const line = [s.id, ...(s.with ?? [])].flatMap((id) => paths.get(id)!)
    const end: V3 = [b.x + b.w / 2, b.y, 0]
    const stop: ModelDiagramStopBlock = {
      id: s.id, n: n + 1, specStep: n + 1, part: '', opId: s.id, group: groupOf(p, s.group), chip: s.name ?? nameOf(p), frame,
      detail: line.map(([a, c]) => ({ a, b: c, r: 0.14, color: 'neuron', opacity: 1 })),
      out: [end, [end[0] + 3, end[1], 0]], bars: [p.id],
    }
    scene.stops.push(stop)
    const last = scene.strip[scene.strip.length - 1]
    if (last && 'label' in last && last.label === stop.group) last.stops.push(stop.id)
    else scene.strip.push({ label: stop.group, stops: [stop.id] })
  }

  const all = [...boxes.values()]
  const x0 = Math.min(...all.map((b) => b.x - b.w / 2))
  const y0 = Math.min(...all.map((b) => b.y - b.h / 2)), y1 = Math.max(...all.map((b) => b.y + b.h / 2))
  const dashes = (a: V3, b: V3, r: number, color: 'fg' | 'muted') => {
    const far = Math.hypot(b[0] - a[0], b[1] - a[1])
    const on = (d: number): V3 => [a[0] + ((b[0] - a[0]) * d) / far, a[1] + ((b[1] - a[1]) * d) / far, 0]
    for (let d = 0; d < far; d += DASH + DASH_GAP) scene.rods.push({ a: on(d), b: on(Math.min(d + DASH, far)), r, color, opacity: 1 })
  }

  // ---- a check: an outline round its parts in each row, which says it is not part of the loop
  for (const s of spec.steps.filter((x) => x.check)) {
    const mine = [s.id, ...(s.with ?? [])].map((id) => boxes.get(id)!)
    for (const [n, row] of [...new Set(mine.map((m) => m.row))].entries()) {
      const here = mine.filter((m) => m.row === row)
      const [l, r] = [Math.min(...here.map((m) => m.x - m.w / 2)) - 5, Math.max(...here.map((m) => m.x + m.w / 2)) + 5]
      const [lo, hi] = [Math.min(...here.map((m) => m.y - m.h / 2)) - 5, Math.max(...here.map((m) => m.y + m.h / 2)) + 2]
      const corner: V3[] = [[l, lo, 0], [r, lo, 0], [r, hi, 0], [l, hi, 0]]
      corner.forEach((c, k) => dashes(c, corner[(k + 1) % 4], 0.12, 'muted'))
      if (!n) scene.labels.push({ p: [(l + r) / 2, lo - 6, 0], cls: 'sec', parts: [['nm', 'a check, not part of the loop']], tag: '*', rank: 60, mode: 'nudge' })
    }
  }

  // ---- the loop: from the model after the update, round the outside, back to the first part
  let left = x0
  if (spec.loop) {
    const from = boxes.get(spec.loop.from)!, to = boxes.get(spec.loop.to)!
    const wide = Math.max(LOOP_WORDS, (y1 - y0) * LOOP_WORDS_TALL)
    const side = x0 - LOOP_OUT, out = from.x - from.w / 2 - MODEL_ROOM - 2, under = rowY[from.row] - rows[from.row].h / 2 - 7
    const route: V3[] = [[from.x - from.w / 2, from.y - from.h / 4, 0], [out, from.y - from.h / 4, 0], [out, under, 0], [side, under, 0], [side, to.y, 0], [to.x - to.w / 2 - 1.2, to.y, 0]]
    for (let n = 0; n + 1 < route.length; n++) dashes(route[n], route[n + 1], 0.3, 'fg')
    const tip = route[route.length - 1]
    for (const dy of [1.8, -1.8]) scene.rods.push({ a: tip, b: [tip[0] - 2.6, tip[1] + dy, 0], r: 0.3, color: 'fg', opacity: 1 })
    scene.labels.push({ p: [side - wide / 2, (to.y + under) / 2, 0], cls: 'sec', parts: [...wrap(spec.loop.label).map((l) => ['nm', l] as [string, string]), ...wrap(spec.loop.note).map((l) => ['', l] as [string, string])], tag: '*', rank: 85, mode: 'fixed' })
    left = side - wide
  }
  scene.all = { cx: (left + farRight) / 2, cy: (y0 + y1) / 2 + 2, hw: (farRight - left) / 2 + 5, hh: (y1 - y0) / 2 + 8 }

  // ---- the words under the drawing
  const part = focus ? parts.get(focus)! : null
  if (part) {
    const step = spec.steps[stepOf.get(part.id)!]
    const items: ModelDiagramCardItemBlock[] = [{ t: 'h2', text: step.name ?? nameOf(part) }, { t: 'p', text: step.text }]
    if (step.check) items.push({ t: 'note', text: 'This step is a check on how the training step went. It is not part of the training loop.' })
    if (spec.loop && (part.id === spec.loop.from || step.with?.includes(spec.loop.from))) items.push({ t: 'note', text: `${spec.loop.label}. ${spec.loop.note}` })
    if (part.note) items.push({ t: 'note', text: part.note })
    // a model shown along with the step's own part still opens its page from here
    const models = (step.with ?? []).map((id) => parts.get(id)!).filter((p) => p.kind === 'model')
    const shown = (p: MethodPartBlock): ModelDiagramCardItemBlock[] => [...(p.note ? [{ t: 'note' as const, text: p.note }] : []), ...methodPartCardBlock(p, context(p))]
    // the sum written out has one home, the stage's top left corner, as on a model's page
    const sum = methodEquationBlock(part, context(part))
    if (sum.length) scene.labels.push({ p: [boxes.get(part.id)!.x, boxes.get(part.id)!.y, 0.4], cls: 'pu eqn', parts: sum.map((l) => ['', l] as [string, string]), tag: `step:${step.id}`, rank: 900, mode: 'dock' })
    scene.what = [...items, ...methodPartCardBlock(part, context(part)), ...(sum.length ? [{ t: 'h3' as const, text: 'The sum, written out' }, ...sum.map((text) => ({ t: 'formula' as const, text }))] : []), ...models.flatMap(shown)]
    if (state.open) scene.open = methodPartTableBlock(part, context(part)) ?? methodPartCardBlock(part, context(part))
  } else scene.what = [{ t: 'h2', text: spec.name }, { t: 'p', text: spec.summary }, ...(spec.loop ? [{ t: 'note' as const, text: `${spec.loop.label}. ${spec.loop.note}` }] : []), ...(values ? runOf(values) : [])]
  return scene
}

/** Where the numbers came from: the models, the run and its date, said on the drawing itself. */
function runOf(values: MethodValues): ModelDiagramCardItemBlock[] {
  return [
    { t: 'sizes', lines: [
      ...Object.entries(values.models).map(([role, m]) => `${role}: ${m.model}${m.revision ? ` (revision ${m.revision.slice(0, 7)})` : ''}`),
      `run ${values.run_id}, ${values.ran.where}, ${values.ran.date}`,
    ] },
  ]
}

/** The stretch of the method a part belongs to, when its step does not say. */
function groupOf(p: MethodPartBlock, given: string | undefined): string {
  if (given) return given
  if (p.kind === 'question' || p.kind === 'text' || p.closed) return 'The text'
  if (p.kind === 'model' || p.kind === 'chances' || p.kind === 'pick') return 'The reading'
  return p.kind === 'update' ? 'The change' : 'The marks'
}

/** The legend, from the kinds of part this method has. */
const legends = new WeakMap<MethodSpec, [string, string][]>()
function legendOf(spec: MethodSpec): [string, string][] {
  let rows = legends.get(spec)
  if (!rows) {
    const has = (k: MethodPartBlock['kind']) => spec.parts.some((p) => p.kind === k)
    rows = [
      ...(has('chances') ? [['Chances ', 'a full bar is 1; each colour is one likely word']] as [string, string][] : []),
      ...(has('mark') ? [['Marks ', 'the tallest bar is the largest mark; red is above 0, blue is below']] as [string, string][] : []),
      ...(spec.parts.some((p) => p.rule === 'ratio') ? [['Ratios ', 'a bar starts at 1; red is above it, blue is below, all on one scale']] as [string, string][] : []),
      ...(has('update') ? [['Weights ', 'the stronger the colour, the further from 0; red is above, blue is below']] as [string, string][] : []),
    ]
    legends.set(spec, rows)
  }
  return rows
}
