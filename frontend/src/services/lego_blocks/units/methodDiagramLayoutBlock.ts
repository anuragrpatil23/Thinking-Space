// The layout engine for method diagrams: a checked method (and the numbers of
// one run, once they are in) goes in, and the same plain scene the model
// layout makes comes out, so the one renderer and the one mount draw both.
// It only decides where each part stands and which lines join them; what a
// part looks like is methodDiagramPartsBlock's. Parts run left to right in the
// order they are listed, wrap to a new row when a row is full, and are joined
// to the parts they read. Pure.
import type { MethodPartBlock, MethodSpec, MethodValues } from './methodDiagramFormatBlock'
import type {
  ModelDiagramCardItemBlock, ModelDiagramFrameBlock, ModelDiagramSceneBlock, ModelDiagramStopBlock, ModelDiagramVec3Block,
} from './modelDiagramLayoutBlock'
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
/** Extra space on each side of a model: its name is wider than its box. */
const MODEL_ROOM = 14

const nameOf = (p: MethodPartBlock) => p.name ?? p.id

export function methodDiagramStopsBlock(spec: MethodSpec): { id: string; opId: string; part: string; specStep: number }[] {
  return spec.steps.map((s, n) => ({ id: s.id, opId: s.id, part: '', specStep: n + 1 }))
}

/** The word to start on: the one with the largest mark, so the first thing shown is something to see. */
export function methodStartWordBlock(spec: MethodSpec, values: MethodValues): number {
  const mark = spec.parts.find((p) => p.kind === 'mark')
  const rows = mark ? values.parts[mark.id]?.words as number[][] | undefined : undefined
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
  const rows: { ids: string[]; h: number }[] = []
  let x = 0
  for (const p of spec.parts) {
    const s = methodPartSizeBlock(p, { values, field })
    const room = p.kind === 'model' ? MODEL_ROOM : 0
    if (!rows.length || (x > 0 && x + s.w + 2 * room > ROW_WIDTH)) { rows.push({ ids: [], h: 0 }); x = 0 }
    const row = rows[rows.length - 1]
    boxes.set(p.id, { x: x + room + s.w / 2, y: 0, w: s.w, h: s.h, row: rows.length - 1 })
    row.ids.push(p.id); row.h = Math.max(row.h, s.h); x += s.w + 2 * room + GAP_X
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
    return { values, field, parts, scene, at: { attempt, word: t }, cell: Math.max(0, Math.min(state.sel[p.id] ?? 0, (grid ? grid.length * grid[0].length : 1) - 1)), focus: stopOf(p.id) === focus, stop: stopOf(p.id), framed: framed.has(p.id) }
  }

  // ---- the lines that join each part to what it reads
  const paths = new Map<string, [V3, V3][]>()
  let over = 0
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
        route.push([a[0] + 2 + lane, a[1], 0], [a[0] + 2 + lane, y, 0], [b[0] - 2 - lane, y, 0], [b[0] - 2 - lane, b[1], 0])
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
  const x0 = Math.min(...all.map((b) => b.x - b.w / 2)), x1 = Math.max(...all.map((b) => b.x + b.w / 2))
  const y0 = Math.min(...all.map((b) => b.y - b.h / 2)), y1 = Math.max(...all.map((b) => b.y + b.h / 2))
  scene.all = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 + 2, hw: (x1 - x0) / 2 + 5, hh: (y1 - y0) / 2 + 8 }

  // ---- the words under the drawing
  const part = focus ? parts.get(focus)! : null
  if (part) {
    const step = spec.steps[stepOf.get(part.id)!]
    const items: ModelDiagramCardItemBlock[] = [{ t: 'h2', text: step.name ?? nameOf(part) }, { t: 'p', text: step.text }]
    if (part.note) items.push({ t: 'note', text: part.note })
    // a model shown along with the step's own part still opens its page from here
    const models = (step.with ?? []).map((id) => parts.get(id)!).filter((p) => p.kind === 'model')
    scene.what = [...items, ...methodPartCardBlock(part, context(part)), ...models.flatMap((p) => methodPartCardBlock(p, context(p)))]
    if (state.open) scene.open = methodPartTableBlock(part, context(part)) ?? methodPartCardBlock(part, context(part))
  } else scene.what = [{ t: 'h2', text: spec.name }, { t: 'p', text: spec.summary }, ...(values ? runOf(values) : [])]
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
  if (p.kind === 'text') return 'The text'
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
      ...(has('update') ? [['Weights ', 'the stronger the colour, the further from 0; red is above, blue is below']] as [string, string][] : []),
    ]
    legends.set(spec, rows)
  }
  return rows
}
