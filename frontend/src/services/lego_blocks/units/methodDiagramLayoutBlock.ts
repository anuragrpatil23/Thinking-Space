// The layout engine for method diagrams: a checked method (and the numbers of
// one run, once they are in) goes in, and the same plain scene the model
// layout makes comes out, so the one renderer and the one mount draw both.
// It only decides where each part stands and which lines join them; what a
// part looks like is methodDiagramPartsBlock's. Parts run left to right in the
// order they are listed, wrap to a new row when a row is full, and are joined
// to the parts they read. Pure.
import type { MethodPartBlock, MethodSpec, MethodValues } from './methodDiagramFormatBlock'
import { methodLimitedBlock } from './methodDiagramLimitBlock'
import type { ModelDiagramCardItemBlock, ModelDiagramColBlock, ModelDiagramFrameBlock, ModelDiagramSceneBlock, ModelDiagramStopBlock, ModelDiagramVec3Block } from './modelDiagramSceneBlock'
import { methodEquationBlock } from './methodDiagramEquationBlock'
import { methodFieldBlock, type MethodInnerBlock, type MethodPartContextBlock, type MethodShapeBlock, type MethodSourceBlock } from './methodDiagramPartsBlock'
import { drawMethodPartBlock, methodPartCardBlock, methodPartKindBlock, methodPartSizeBlock, methodPartTableBlock } from './methodDiagramRegistryBlock'
import { placeMethodRowsBlock, routeMethodJoinBlock } from './methodDiagramRowsBlock'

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

/** A values file as a method's source: the one provider beside a training run (trainingMethodSourceBlock). */
export function methodValuesSourceBlock(values: MethodValues | null): MethodSourceBlock {
  return { values, run: null, about: () => (values ? runOf(values) : []) }
}
const isSource = (from: MethodValues | MethodSourceBlock | null): from is MethodSourceBlock => !!from && typeof (from as MethodSourceBlock).about === 'function'

interface BoxBlock { x: number; y: number; w: number; h: number; row: number }
interface RowBlock { ids: string[]; h: number }

/** Where each part stands: where the file says, or in rows, as wide as it takes to stay low enough. */
function placeParts(spec: MethodSpec, sizes: Map<string, MethodShapeBlock | null>): { placed: boolean; boxes: Map<string, BoxBlock>; rows: RowBlock[]; rowY: number[] } {
  const placed = spec.rows ? placeMethodRowsBlock(spec, sizes) : null
  const boxes = new Map<string, BoxBlock>(placed ?? [])
  let rows: RowBlock[] = []
  for (let wide = ROW_WIDTH; !placed; wide *= 1.2) {
    rows = []
    let x = 0
    for (const p of spec.parts) {
      const s = sizes.get(p.id)
      if (!s) continue
      const room = p.kind === 'model' ? MODEL_ROOM : 0
      if (!rows.length || (x > 0 && x + s.w + 2 * room > wide)) { rows.push({ ids: [], h: 0 }); x = 0 }
      const row = rows[rows.length - 1]
      boxes.set(p.id, { x: x + room + s.w / 2, y: 0, w: s.w, h: s.h, row: rows.length - 1 })
      row.ids.push(p.id); row.h = Math.max(row.h, s.h); x += s.w + 2 * room + GAP_X
    }
    if (rows.length <= 1 || rows.reduce((sum, r) => sum + r.h + GAP_Y, -GAP_Y) <= MOST_TALL) break
  }
  const rowY: number[] = []
  rows.forEach((r, n) => { rowY.push(n ? rowY[n - 1] - rows[n - 1].h / 2 - GAP_Y - r.h / 2 : 0); for (const id of r.ids) boxes.get(id)!.y = rowY[n] })
  return { placed: !!placed, boxes, rows, rowY }
}

// A step frames its own part, and any part it shows along with it that stands next to that and is small. A second
// field of words would halve the size of both, so the others keep their shapes outside the view.
// Where the file places the parts, a step frames all that it shows.
function framedParts(spec: MethodSpec, placed: boolean, boxes: Map<string, BoxBlock>, fieldWidth: number): Set<string> {
  return new Set(placed ? spec.parts.map((p) => p.id) : spec.steps.flatMap((s) => {
    const at = spec.parts.findIndex((p) => p.id === s.id)
    const near = [spec.parts[at - 1], spec.parts[at + 1]].filter((p) => p && s.with?.includes(p.id) && boxes.get(p.id)!.row === boxes.get(s.id)!.row && boxes.get(p.id)!.w < fieldWidth / 2)
    return [s.id, ...near.map((p) => p.id)]
  }))
}

/** What every step of the layout reads, and the scene it adds to. */
interface LayingOutBlock extends ReturnType<typeof placeParts> {
  spec: MethodSpec
  scene: ModelDiagramSceneBlock
  source: MethodSourceBlock
  parts: Map<string, MethodPartBlock>
  field: ReturnType<typeof methodFieldBlock>
  framed: Set<string>
  /** The step in view, when it is one of the method's own. */
  focus: string | null
  /** The step each part is shown in, by its place and by its id. */
  stepOf: Map<string, number>
  stopOf: (id: string) => string
  context: (p: MethodPartBlock) => MethodPartContextBlock
}
type PathsBlock = Map<string, [V3, V3][]>

/** A line along a route with an arrow head at its end; gives back the end and the direction it comes in from. */
function drawArrow(scene: ModelDiagramSceneBlock, route: V3[], ink: ModelDiagramColBlock): { tip: V3; d: number; dx: number; dy: number } {
  for (let n = 0; n + 1 < route.length; n++) scene.rods.push({ a: route[n], b: route[n + 1], r: 0.09, color: ink, opacity: 1 })
  const a = route[route.length - 2], b = route[route.length - 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = ((b[0] - a[0]) / d) * 0.4, dy = ((b[1] - a[1]) / d) * 0.4
  for (const s of [1, -1]) scene.rods.push({ a: b, b: [b[0] - dx * 1.6 + s * dy * 0.9, b[1] - dy * 1.6 - s * dx * 0.9, b[2]], r: 0.09, color: ink, opacity: 1 })
  return { tip: b, d, dx, dy }
}

function dashes(scene: ModelDiagramSceneBlock, a: V3, b: V3, r: number, color: 'fg' | 'muted'): void {
  const far = Math.hypot(b[0] - a[0], b[1] - a[1])
  const on = (d: number): V3 => [a[0] + ((b[0] - a[0]) * d) / far, a[1] + ((b[1] - a[1]) * d) / far, 0]
  for (let d = 0; d < far; d += DASH + DASH_GAP) scene.rods.push({ a: on(d), b: on(Math.min(d + DASH, far)), r, color, opacity: 1 })
}

// Where the file places the parts, a line takes its path from where the two stand, in the colour of what it carries,
// with an arrow head, and with the sign of what is done on the way in.
function joinPlacedParts({ spec, scene, parts, boxes, stopOf }: LayingOutBlock): PathsBlock {
  const paths: PathsBlock = new Map()
  for (const p of spec.parts) {
    const to = boxes.get(p.id), kind = methodPartKindBlock(p)!, mine: [V3, V3][] = []
    paths.set(p.id, mine)
    if (!to) continue
    for (const id of kind.joined ? kind.joined(p) : p.in) {
      const from = boxes.get(id)
      if (!from) continue
      const route = routeMethodJoinBlock(from, to), ink: ModelDiagramColBlock = kind.inkIn ?? methodPartKindBlock(parts.get(id)!)!.ink ?? 'neuron'
      for (let n = 0; n + 1 < route.length; n++) mine.push([route[n], route[n + 1]])
      const { tip: b, d, dx, dy } = drawArrow(scene, route, ink)
      if (kind.sign && d > 3) scene.sprites.push({ p: [b[0] - dx * 5, b[1] - dy * 5, 0.4], text: kind.sign, stop: stopOf(p.id) })
      if (p.line) scene.labels.push({ p: [(route[0][0] + route[1][0]) / 2, (route[0][1] + route[1][1]) / 2 + 0.9, 0.2], cls: ink === 'neuron' ? 'pu' : ink === 'ex' ? 'ex' : 'sl', parts: [['', p.line]], tag: '*', rank: 55, mode: 'slide' })
    }
  }
  return paths
}

/** The lines between parts that stand in rows, and how far right the furthest of them runs. */
function joinRowParts({ spec, scene, source: { values }, boxes, rows, rowY, field, focus, stopOf }: LayingOutBlock, channel: number): { paths: PathsBlock; farRight: number } {
  const paths: PathsBlock = new Map()
  let over = 0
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
  return { paths, farRight }
}

/** The parts themselves, each with its title or its name. */
function drawParts({ spec, scene, placed, boxes, framed, stepOf, context }: LayingOutBlock): void {
  for (const p of spec.parts) {
    const b = boxes.get(p.id), n = stepOf.get(p.id)!, chip = spec.steps[n].name ?? nameOf(p)
    if (!b) continue
    drawMethodPartBlock(p, b.x, b.y, context(p))
    // where the file places the parts, each has its own words: only a step's own part gets a title, larger than any inside a part that opens
    if (placed) { if (spec.steps[n].id === p.id) scene.labels.push({ p: [b.x, b.y + b.h / 2 + 2.6, 0.4], cls: 'ttl big', parts: [['', `${n + 1}. ${chip}`]], tag: '*', stop: p.id, rank: 200, mode: 'slide', short: String(n + 1), anchor: 'bottom' }); continue }
    // a step that shows several parts has its title over its own part; each of the others has its name
    if (spec.steps[n].id !== p.id) { if (framed.has(p.id)) scene.labels.push({ p: [b.x, b.y + b.h / 2 + 2.6, 0], cls: 'sec', parts: [['nm', nameOf(p)]], tag: `step:${spec.steps[n].id}`, rank: 47, mode: 'nudge', anchor: 'bottom' }); continue }
    scene.labels.push({ p: [b.x, b.y + b.h / 2 + 2.6, 0], cls: 'ttl', parts: [['', `${n + 1}. ${chip}`]], tag: '*', stop: p.id, rank: 80, mode: 'slide', short: String(n + 1), anchor: 'bottom' })
  }
}

/** A stop for each step: what it frames, the lines it lights up, and its place in the strip. */
function addStops({ spec, scene, placed, parts, boxes, framed, context }: LayingOutBlock, paths: PathsBlock): void {
  for (const [n, s] of spec.steps.entries()) {
    const p = parts.get(s.id)!, b = boxes.get(s.id) ?? { x: 0, y: 0, w: 0, h: 0, row: 0 }
    const mine = [s.id, ...(s.with ?? []), ...(s.view ?? [])].filter((id) => framed.has(id) && boxes.has(id)).map((id) => boxes.get(id)!)
    if (!mine.length) mine.push(b)
    const [l, r, lo, hi] = [Math.min(...mine.map((m) => m.x - m.w / 2)), Math.max(...mine.map((m) => m.x + m.w / 2)), Math.min(...mine.map((m) => m.y - m.h / 2)), Math.max(...mine.map((m) => m.y + m.h / 2))]
    // where the file places the parts, a part's own words are inside its size: the view adds room for the title over it and a little under it
    const frame: ModelDiagramFrameBlock = placed
      ? { cx: (l + r) / 2, cy: (lo + hi) / 2 + 1.8, hw: (r - l) / 2 + 3, hh: (hi - lo) / 2 + 2.8 }
      : { cx: (l + r) / 2, cy: (lo + hi) / 2 + 0.6, hw: Math.max(13, (r - l) / 2 + 3), hh: Math.max(9, (hi - lo) / 2 + 4) }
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
}

/** A check: an outline round its parts in each row, which says it is not part of the loop. */
function outlineChecks({ spec, scene, boxes }: LayingOutBlock): void {
  for (const s of spec.steps.filter((x) => x.check)) {
    const mine = [s.id, ...(s.with ?? [])].filter((id) => boxes.has(id)).map((id) => boxes.get(id)!)
    for (const [n, row] of [...new Set(mine.map((m) => m.row))].entries()) {
      const here = mine.filter((m) => m.row === row)
      const [l, r] = [Math.min(...here.map((m) => m.x - m.w / 2)) - 5, Math.max(...here.map((m) => m.x + m.w / 2)) + 5]
      const [lo, hi] = [Math.min(...here.map((m) => m.y - m.h / 2)) - 5, Math.max(...here.map((m) => m.y + m.h / 2)) + 2]
      const corner: V3[] = [[l, lo, 0], [r, lo, 0], [r, hi, 0], [l, hi, 0]]
      corner.forEach((c, k) => dashes(scene, c, corner[(k + 1) % 4], 0.12, 'muted'))
      if (!n) scene.labels.push({ p: [(l + r) / 2, lo - 6, 0], cls: 'sec', parts: [['nm', 'a check, not part of the loop']], tag: '*', rank: 60, mode: 'nudge' })
    }
  }
}

/** The loop: from the model after the update, round the outside, back to the first part. Gives back how far left the drawing now runs. */
function drawLoop({ spec, scene, placed, parts, boxes, rows, rowY }: LayingOutBlock, { x0, y0, y1 }: { x0: number; y0: number; y1: number }): number {
  let left = x0
  if (spec.loop && placed) {
    // where the file places the parts, the loop is a line like any other, with its words on it
    const a = boxes.get(spec.loop.from), b = boxes.get(spec.loop.to)
    if (a && b) {
      const route = routeMethodJoinBlock(a, b), ink: ModelDiagramColBlock = methodPartKindBlock(parts.get(spec.loop.from)!)!.ink ?? 'fg'
      drawArrow(scene, route, ink)
      scene.labels.push({ p: [(route[0][0] + route[1][0]) / 2, (route[0][1] + route[1][1]) / 2 + 0.9, 0.2], cls: 'ex', parts: [['', spec.loop.label]], tag: '*', rank: 55, mode: 'slide' })
    }
  } else if (spec.loop) {
    const from = boxes.get(spec.loop.from)!, to = boxes.get(spec.loop.to)!
    const wide = Math.max(LOOP_WORDS, (y1 - y0) * LOOP_WORDS_TALL)
    const side = x0 - LOOP_OUT, out = from.x - from.w / 2 - MODEL_ROOM - 2, under = rowY[from.row] - rows[from.row].h / 2 - 7
    const route: V3[] = [[from.x - from.w / 2, from.y - from.h / 4, 0], [out, from.y - from.h / 4, 0], [out, under, 0], [side, under, 0], [side, to.y, 0], [to.x - to.w / 2 - 1.2, to.y, 0]]
    for (let n = 0; n + 1 < route.length; n++) dashes(scene, route[n], route[n + 1], 0.3, 'fg')
    const tip = route[route.length - 1]
    for (const dy of [1.8, -1.8]) scene.rods.push({ a: tip, b: [tip[0] - 2.6, tip[1] + dy, 0], r: 0.3, color: 'fg', opacity: 1 })
    scene.labels.push({ p: [side - wide / 2, (to.y + under) / 2, 0], cls: 'sec', parts: [...wrap(spec.loop.label).map((l) => ['nm', l] as [string, string]), ...wrap(spec.loop.note).map((l) => ['', l] as [string, string])], tag: '*', rank: 85, mode: 'fixed' })
    left = side - wide
  }
  return left
}

/** The words under the drawing for the step of this part. */
function partWords({ spec, scene, placed, parts, boxes, stepOf, context }: LayingOutBlock, part: MethodPartBlock, open: boolean): void {
  const step = spec.steps[stepOf.get(part.id)!]
  // where the file places the parts the walk-through is a numbered loop, and the card says which step of how many this is
  const items: ModelDiagramCardItemBlock[] = [{ t: 'h2', text: placed ? `Step ${stepOf.get(part.id)! + 1} of ${spec.steps.length}: ${step.name ?? nameOf(part)}` : step.name ?? nameOf(part) }, { t: 'p', text: step.text }]
  if (step.check) items.push({ t: 'note', text: 'This step is a check on how the training went. It is not part of the training loop.' })
  if (spec.loop && (part.id === spec.loop.from || step.with?.includes(spec.loop.from))) items.push({ t: 'note', text: `${spec.loop.label}. ${spec.loop.note}` })
  if (part.note) items.push({ t: 'note', text: part.note })
  // a model shown along with the step's own part still opens its page from here
  const models = (step.with ?? []).map((id) => parts.get(id)!).filter((p) => p.kind === 'model')
  const shown = (p: MethodPartBlock): ModelDiagramCardItemBlock[] => [...(p.note ? [{ t: 'note' as const, text: p.note }] : []), ...methodPartCardBlock(p, context(p))]
  // a side piece has no step of its own, so what it has to say is said with the part it stands beside
  const sides = (step.with ?? []).map((id) => parts.get(id)!).filter((p) => p.side_of !== undefined && p.kind !== 'model' && boxes.has(p.id))
  // the sum written out has one home, the stage's top left corner, as on a model's page
  const sum = methodEquationBlock(part, context(part))
  if (sum.length) scene.labels.push({ p: [boxes.get(part.id)!.x, boxes.get(part.id)!.y, 0.4], cls: 'pu eqn', parts: sum.map((l) => ['', l] as [string, string]), tag: `step:${step.id}`, rank: 900, mode: 'dock' })
  scene.what = [...items, ...methodPartCardBlock(part, context(part)), ...(sum.length ? [{ t: 'h3' as const, text: 'The sum, written out' }, ...sum.map((text) => ({ t: 'formula' as const, text }))] : []), ...models.flatMap(shown), ...sides.flatMap(shown)]
  if (open) scene.open = methodPartTableBlock(part, context(part)) ?? methodPartCardBlock(part, context(part))
}

/**
 * Lay a method out. The numbers come from a source: a values file (given as it is, or null before it is in), or
 * anything else that answers the same few questions, such as a training run at one of its steps.
 */
export function layoutMethodDiagramBlock(spec: MethodSpec, from: MethodValues | MethodSourceBlock | null, state: MethodDiagramStateBlock): ModelDiagramSceneBlock {
  const source = isSource(from) ? from : methodValuesSourceBlock(from), { values, run } = source
  const parts = new Map(spec.parts.map((p) => [p.id, p]))
  // Before the numbers are in, the parts stand in the size of an ordinary text.
  const field = methodFieldBlock(values?.attempts ?? [{ id: '', words: new Array(176).fill(''), first_marked: 0, ended: 'stopped' }])
  const focus = state.focus && spec.steps.some((s) => s.id === state.focus) ? state.focus : null
  // a step in view that is not one of the method's own is one inside a part that opens
  const within = !!state.focus && !focus
  // the step each part is shown in
  const stepOf = new Map(spec.steps.flatMap((s, n) => [s.id, ...(s.with ?? [])].map((id) => [id, n] as [string, number])))
  const stopOf = (id: string) => spec.steps[stepOf.get(id)!].id

  // ---- where each part stands
  // A part without a size has nothing to draw (its data is absent): it stands nowhere, and no line goes to it.
  const sizes = new Map<string, MethodShapeBlock | null>(spec.parts.map((p) => [p.id, methodPartSizeBlock(p, { values, field, run })]))
  const standing = placeParts(spec, sizes), { placed, boxes } = standing
  const framed = framedParts(spec, placed, boxes, field.w)

  const scene: ModelDiagramSceneBlock = {
    stops: [], strip: [], all: { cx: 0, cy: 0, hw: 1, hh: 1 }, grids: [], slabs: [], rods: [], lines: [], sprites: [], dots: [], labels: [],
    what: [], weights: [], at: null, tokens: [], batch: 1, passes: null, legend: legendOf(spec), dense: false, heads: null, examples: null, open: null,
  }

  // ---- the word in use
  const total = values?.attempts.reduce((s, a) => s + a.words.length, 0) ?? 0
  let t = Math.max(0, Math.min(state.t, total - 1)), attempt = 0
  while (values && t >= values.attempts[attempt].words.length) t -= values.attempts[attempt++].words.length
  const kept = new Map<string, MethodInnerBlock>()
  const context = (p: MethodPartBlock): MethodPartContextBlock => {
    const grid = values?.parts[p.id]?.before
    return { values, run, number: stepOf.get(p.id)! + 1, within, view: state.focus, box: (id) => boxes.get(id) ?? null, keep: (inner) => { kept.set(inner.id, inner) }, kept: (id) => kept.get(id) ?? null, field, parts, scene, at: { attempt, word: t }, cell: Math.max(0, Math.min(state.sel[p.id] ?? 0, (grid ? grid.length * grid[0].length : 1) - 1)), focus: stopOf(p.id) === focus, aside: !!focus && stopOf(p.id) !== focus, stop: stopOf(p.id), framed: framed.has(p.id) }
  }

  const all: LayingOutBlock = { ...standing, spec, scene, source, parts, field, framed, focus, stepOf, stopOf, context }

  // ---- the lines that join each part to what it reads
  // a line to a row further down runs beside the rows between, never through them
  const channel = Math.max(...[...boxes.values()].map((b) => b.x + b.w / 2)) + 5
  const { paths, farRight } = placed ? { paths: joinPlacedParts(all), farRight: channel - 5 } : joinRowParts(all, channel)

  // ---- the parts, their titles and their stops, the checks and the loop
  drawParts(all)
  addStops(all, paths)
  const stood = [...boxes.values()]
  const x0 = Math.min(...stood.map((b) => b.x - b.w / 2))
  const y0 = Math.min(...stood.map((b) => b.y - b.h / 2)), y1 = Math.max(...stood.map((b) => b.y + b.h / 2))
  outlineChecks(all)
  const left = drawLoop(all, { x0, y0, y1 })
  scene.all = { cx: (left + farRight) / 2, cy: (y0 + y1) / 2 + 2, hw: (farRight - left) / 2 + 5, hh: (y1 - y0) / 2 + 8 }
  if (placed) { const x1 = Math.max(...stood.map((b) => b.x + b.w / 2)); scene.all = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 + 1, hw: (x1 - x0) / 2 + 9, hh: (y1 - y0) / 2 + 5 } }

  // ---- a part that opened into a drawing of its own: its steps follow the method's, and one of them may be the step in view
  const inner = [...kept.values()][0] ?? null
  if (inner) {
    scene.stops.push(...inner.scene.stops); scene.strip.push(...inner.scene.strip)
    scene.tokens = inner.scene.tokens; scene.batch = inner.scene.batch; scene.examples = inner.scene.examples
    if (!focus) { scene.at = inner.scene.at; scene.heads = inner.scene.heads }
  }

  // ---- the words under the drawing
  const part = focus ? parts.get(focus)! : null
  if (part) partWords(all, part, !!state.open)
  else if (within && inner) {
    scene.what = inner.scene.what; scene.weights = inner.scene.weights; scene.open = inner.scene.open
  } else scene.what = [{ t: 'h2', text: spec.name }, { t: 'p', text: spec.summary }, ...(spec.loop ? [{ t: 'note' as const, text: `${spec.loop.label}. ${spec.loop.note}` }] : []), ...source.about()]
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
    // each kind's own rows, in the order the parts are listed, each once
    rows = []
    for (const p of spec.parts) for (const row of methodPartKindBlock(p)?.legend?.(p) ?? []) if (!rows.some((r) => r[0] === row[0])) rows.push(row)
    legends.set(spec, rows)
  }
  return rows
}
