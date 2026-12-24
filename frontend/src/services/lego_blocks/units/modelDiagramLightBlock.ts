// Lighting parts of a model that are not one whole step: several steps at once,
// the token numbers before the tables, or one half of a step that draws two
// things (the two tables of the embedding, a layer and the bend after it).
// A drawing asks for them by the model file's own ids (kit.model, in
// drawingModelBlock). Pure: ids go in, and what to light comes out.
//
// Notes: docs/reference/blocks/model-diagram-layout.md, "Lighting parts".
import { modelDiagramPlanOfBlock } from './modelDiagramPlanBlock'
import type { ModelDiagramRodBlock, ModelDiagramSceneBlock, ModelDiagramVec3Block } from './modelDiagramSceneBlock'
import type { ModelSpec } from './modelDiagramFormatBlock'

/** What the layout is asked to colour in place of the one step in focus. Each list holds stop ids. */
export interface ModelDiagramLightStateBlock {
  light?: {
    /** Every stop a lit part belongs to: a model built from others opens the parts that hold them. */
    steps: string[]
    /** Stops whose input tiles are coloured. */
    reads: string[]
    /** Stops whose own row and tile are picked out in the bar they make. */
    makes: string[]
  } | null
}

/** One thing that can be lit. */
export type ModelDiagramPieceBlock =
  | { kind: 'step'; stop: string }
  /** A layer drawn together with its bend: the sums, before it. */
  | { kind: 'sum'; stop: string }
  /** The same step's bend alone. */
  | { kind: 'bend'; stop: string }
  /** One table of the embedding. */
  | { kind: 'table'; stop: string; slice: string }
  /** The token numbers, before the tables. */
  | { kind: 'tokens'; stop: string }
  /** What an op makes, when the op is drawn inside another's step (the add after two tables). */
  | { kind: 'made'; stop: string }
  /** A bar that goes in and has no step (a picture's patches). */
  | { kind: 'given'; key: string }

/**
 * What an id names. A step's id is that step, an op's id all of its steps, a
 * tensor's id the part that makes or holds it. `<op>.bend` is the bend of a
 * layer drawn with one, which has no id of its own. Empty for an unknown id.
 */
export function modelDiagramPiecesBlock(spec: ModelSpec, id: string): ModelDiagramPieceBlock[] {
  const plan = modelDiagramPlanOfBlock(spec), { stops, embed } = plan
  const step = (s: { id: string }): ModelDiagramPieceBlock => ({ kind: 'step', stop: s.id })
  const own = stops.find((s) => s.id === id)
  if (own) return [step(own)]
  for (const s of stops) if (s.pre) {
    if (id === s.pre || id === `${s.opId}.${s.part}` || s.w.includes(id) || s.b.includes(id)) return [{ kind: 'sum', stop: s.id }]
    if (id === `${s.opId}.bend`) return [{ kind: 'bend', stop: s.id }]
  }
  const op = spec.ops.find((o) => o.id === id)
  const input = spec.ops.find((o) => o.kind === 'input' && (o.id === id || o.out.includes(id)))
  if (embed) {
    const at = spec.ops.findIndex((o) => o.id === embed.stop), reader = spec.ops[at], place = spec.ops[at + 1]
    if (input && input.out.some((t) => reader.in.includes(t))) return [{ kind: 'tokens', stop: embed.stop }]
    for (const t of embed.tables) {
      const o = t.rowLabel === 'token' ? reader : place
      if (id === t.slice || (embed.tables.length > 1 && o.weights.includes(id)) || (t.rowLabel === 'position' && id === o.id)) return [{ kind: 'table', stop: embed.stop, slice: t.slice }]
    }
  }
  if (input) return input.out.filter((t) => plan.bars.has(t)).map((key) => ({ kind: 'given', key }))
  const all = stops.filter((s) => s.opId === id)
  if (all.length) return all.map(step)
  const made = op && stops.find((s) => op.out.includes(s.key))
  if (made) return [{ kind: 'made', stop: made.id }]
  const holds = stops.find((s) => s.key === id) ?? stops.find((s) => s.w.includes(id) || s.b.includes(id))
  return holds ? [step(holds)] : []
}

/** What the layout has to colour for these pieces. */
export function modelDiagramLightBlock(pieces: ModelDiagramPieceBlock[]): NonNullable<ModelDiagramLightStateBlock['light']> {
  const of = (...kinds: ModelDiagramPieceBlock['kind'][]) => [...new Set(pieces.flatMap((p) => ('stop' in p && kinds.includes(p.kind) ? [p.stop] : [])))]
  return { steps: of('step', 'sum', 'bend', 'table', 'tokens', 'made'), reads: of('step', 'sum'), makes: of('step', 'bend', 'made') }
}

// The token numbers' column: where the layout writes the words as row numbers, left of the tables.
const TOKENS_X = -17.2, TOKENS_ROW = 0.42
function tokenColumn(scene: ModelDiagramSceneBlock, spec: ModelSpec) {
  const plan = modelDiagramPlanOfBlock(spec), embed = plan.embed!
  const table = scene.grids.find((g) => g.key === `table:${embed.tables[0].slice}`)
  const rows = table?.nR ?? 1, y = plan.stops.find((s) => s.id === embed.stop)!.uy
  return { x: embed.x + TOKENS_X, y, rows, table, rowY: (r: number) => y + ((rows - 1) / 2 - r) * TOKENS_ROW }
}

/** Where a piece stands. `scene` must be laid out with a `light`, which is when a bend says where it is. */
export function modelDiagramPieceAtBlock(scene: ModelDiagramSceneBlock, spec: ModelSpec, piece: ModelDiagramPieceBlock): ModelDiagramVec3Block | null {
  const grid = (key: string): ModelDiagramVec3Block | null => { const g = scene.grids.find((x) => x.key === key); return g ? [g.cx, g.cy, 0] : null }
  if (piece.kind === 'given') return grid(piece.key)
  if (piece.kind === 'table') return grid(`table:${piece.slice}`)
  if (piece.kind === 'tokens') { const c = tokenColumn(scene, spec); return [c.x, c.y, 0] }
  if (piece.kind === 'made') return grid(modelDiagramPlanOfBlock(spec).stops.find((s) => s.id === piece.stop)!.key)
  const bend = piece.kind === 'bend' && scene.stops.find((s) => s.id === piece.stop)?.bend
  if (bend && bend.length) {
    const mid = (n: 0 | 1) => { const v = bend.flatMap((l) => [l.a[n], l.b[n]]); return (Math.min(...v) + Math.max(...v)) / 2 }
    return [mid(0), mid(1), bend[0].a[2]]
  }
  return scene.sprites.find((s) => s.stop === piece.stop)?.p ?? null
}

/** The thick dashed lines of what is lit, and the way out of each. */
export interface ModelDiagramLitLinesBlock { detail: ModelDiagramRodBlock[]; out?: [ModelDiagramVec3Block, ModelDiagramVec3Block] }

/**
 * Finish a scene that was laid out with these pieces lit: the half that is not
 * lit gives up its colour, the token numbers are drawn, and the lines to draw
 * thick come back. It changes the scene it is given.
 */
export function lightModelDiagramSceneBlock(scene: ModelDiagramSceneBlock, spec: ModelSpec, pieces: ModelDiagramPieceBlock[], t: number): ModelDiagramLitLinesBlock[] {
  const plain = (key: string) => { const g = scene.grids.find((x) => x.key === key); if (g) g.colors = g.colors.map(() => 'tile') }
  const has = (kind: ModelDiagramPieceBlock['kind'], stop: string) => pieces.some((p) => p.kind === kind && 'stop' in p && p.stop === stop)
  const embed = modelDiagramPlanOfBlock(spec).embed
  if (embed && !has('step', embed.stop) && pieces.some((p) => 'stop' in p && p.stop === embed.stop)) {
    for (const tb of embed.tables) if (!pieces.some((p) => p.kind === 'table' && p.slice === tb.slice)) plain(`table:${tb.slice}`)
  }
  return pieces.map((piece): ModelDiagramLitLinesBlock => {
    if (piece.kind === 'given') {
      const g = scene.grids.find((x) => x.key === piece.key)
      if (g) g.colors = g.colors.map((c) => (c === 'tile' ? ['tile', 'neuron', 0.45] : c))
      return { detail: [] }
    }
    const stop = scene.stops.find((s) => s.id === piece.stop)
    if (!stop) return { detail: [] }
    switch (piece.kind) {
      case 'step': return { detail: stop.detail, out: stop.out }
      case 'sum': return { detail: stop.detail }
      case 'made': return { detail: [], out: stop.out }
      case 'bend':
        if (!has('sum', stop.id) && !has('step', stop.id)) plain(`table:${stop.id}`)
        return { detail: stop.bend ?? [], out: stop.out }
      case 'table': {
        const g = scene.grids.find((x) => x.key === `table:${piece.slice}`)
        return { detail: g ? stop.detail.filter((l) => Math.abs(l.a[0] - g.cx) <= g.w / 2 && Math.abs(l.a[1] - g.cy) <= g.h / 2) : [] }
      }
      case 'tokens': {
        const c = tokenColumn(scene, spec), on = Math.max(0, Math.min(t, c.rows - 1)), g = c.table
        for (let r = 0; r < c.rows; r++) scene.slabs.push({ c: [c.x, c.rowY(r), 0.15], w: 2, h: 0.32, d: 0.3, color: r === on ? 'neuron' : ['tile', 'neuron', 0.22], opacity: 1, edge: 'neuron', edgeOpacity: 0.6 })
        if (!g) return { detail: [] }
        return { detail: [{ a: [c.x + 1.05, c.rowY(on), 0.2], b: [g.cx - g.w / 2 - 0.12, g.cy - (on - (g.nR - 1) / 2) * g.p, 0.2], r: 0.03, color: 'neuron', opacity: 1 }] }
      }
    }
  })
}
