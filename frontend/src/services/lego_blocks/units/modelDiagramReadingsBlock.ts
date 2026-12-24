// What the saved numbers of one input say: the words read so far, the name of every row, the rows and columns
// each bar draws, and which head, example and pass they are of. A number that was not saved is NaN, never
// another one standing in for it. Pure.
import type { ModelSpec, ModelValues } from './modelDiagramFormatBlock'
import { modelDiagramColumnsBlock, modelDiagramCountBlock as fmtN } from './modelDiagramNumbersBlock'
import type { ModelDiagramBarPlanBlock, ModelDiagramPlanBlock, ModelDiagramStopPlanBlock } from './modelDiagramPlanBlock'
import type { ModelDiagramHostStateBlock, ModelDiagramPassStateBlock, ModelDiagramSceneBlock, ModelDiagramStateBlock } from './modelDiagramSceneBlock'

/** How many numbers of a row a sum is worked out from, one by one. */
export const MODEL_DIAGRAM_WINDOW_BLOCK = 8
const MAX_ROWS = 32

/** The state one scene is laid out for. */
export type ModelDiagramLayoutStateBlock = ModelDiagramStateBlock & ModelDiagramPassStateBlock & ModelDiagramHostStateBlock
/** The rows and columns a bar draws. -Infinity is masked, NaN is not saved. */
export interface ModelDiagramBarNumbersBlock { rows: number[][]; kind: 'act' | 'score' | 'prob'; size: number; real: boolean }
export type ModelDiagramReadingsBlock = ReturnType<typeof readModelDiagramNumbersBlock>

export function readModelDiagramNumbersBlock(spec: ModelSpec, plan: ModelDiagramPlanBlock, values: ModelValues | null, state: ModelDiagramLayoutStateBlock) {
  const allTokens = values?.tokens ?? []
  const promptLen = values?.prompt_tokens && values.prompt_tokens <= allTokens.length ? values.prompt_tokens : allTokens.length
  const passCount = Math.max(1, Math.min(allTokens.length, MAX_ROWS) - promptLen + 1)
  const pass = Math.max(0, Math.min(state.pass ?? 0, passCount - 1))
  // One pass reads the first tokens only; earlier rows are the same on every pass.
  const tokens = allTokens.slice(0, promptLen + pass)
  const showNew = (state.showNew ?? true) && pass > 0
  const top = values?.top_by_pass?.[pass] as Record<string, unknown> | undefined
  const T = Math.max(1, Math.min(MAX_ROWS, tokens.length || spec.axes.tokens || 1))
  const batch = spec.axes.batch ?? 1
  const word = (r: number) => tokens[r] ?? String(r + 1)
  const more = (values ?? {}) as unknown as { picture?: { first_row?: number; last_row?: number }; attention_last_row?: Record<string, Record<string, number[]>>; attention_last_row_every?: number; token_ids?: number[]; labels?: Record<string, string[]>; row_stats?: Record<string, { mean: number[]; sd: number[] }> }
  const pic = typeof more.picture?.first_row === 'number' && typeof more.picture?.last_row === 'number' ? { first: more.picture.first_row, last: more.picture.last_row } : null
  // A head other than the first is drawn only where its numbers exist: the attention weights and the mix that uses them,
  // and the similarity scores when the values carry every head's (`attention_scores`).
  // Everywhere else the drawing stays on head 1, whatever the picker was last left at.
  const headParts = (s: ModelDiagramStopPlanBlock | undefined) => !!s && (s.part === 'weights' || s.part === 'mix' || (s.part === 'scores' && Boolean(values?.attention_scores?.[s.opId])))
  const light = state.light, headStep = plan.stops.find((s) => (light ? light.steps.includes(s.id) && headParts(s) : s.id === state.focus))
  const head = headParts(headStep) ? Math.max(0, Math.floor(state.head ?? 0)) : 0
  // An attention map as the file writes it ({ rows, row_ids }) or as the parser hands it on (rows, with the ids beside).
  const attMap = (op: string, h: number): { rows: number[][]; ids?: number[] } | null => {
    const m = values?.attention?.[op]?.[String(h)] as unknown
    if (!m) return null
    if (Array.isArray(m)) return { rows: m as number[][], ids: values?.attention_row_ids?.[op]?.[String(h)] }
    const o = m as { rows?: number[][]; row_ids?: number[] }
    return o.rows ? { rows: o.rows, ids: o.row_ids } : null
  }
  const attOf = (slice: string) => slice.replace(/\.(weights|scores)$/, '')
  /** The token (or patch) number of a bar's row, when its rows are tokens. */
  const tokenRows = (slice: string) => { const t = spec.tensors.find((x) => x.id === slice); return !t || t.axes.includes('tokens') }
  const rowToken = (slice: string, r: number): number | null => {
    if (!tokenRows(slice)) return null
    const sl = values?.slices?.[slice]
    if (!sl) { const am = attMap(attOf(slice), 0); return am ? am.ids?.[r] ?? r : values ? r : null }
    const rowsAxis = sl.shape.length >= 2 ? sl.shape[sl.shape.length - 2] : 0
    return rowsAxis === allTokens.length || !sl.row_ids ? sl.row_ids?.[r] ?? r : null
  }
  const isPic = (slice: string, r: number) => { const n = rowToken(slice, r); return pic !== null && n !== null && allTokens.length > pic.last && n >= pic.first && n <= pic.last && /pad|image/i.test(allTokens[n] ?? '') }
  // The name of a bar's row: its token, or the row's number when the rows are not tokens (patches) or were chosen.
  const rowName = (slice: string, r: number) => {
    const n = rowToken(slice, r)
    if (n === null) { const am = attMap(attOf(slice), 0); return values?.slices?.[slice] || am || !tokenRows(slice) ? `row ${fmtN((values?.slices?.[slice]?.row_ids?.[r] ?? am?.ids?.[r] ?? r) + 1)}` : word(r) }
    if (isPic(slice, r)) return `picture ${fmtN(n - pic!.first + 1)}`
    return allTokens[n] ?? String(n + 1)
  }

  // A slice saved for several examples holds one block of rows per example.
  let exampleCount = 1
  for (const sl of Object.values(values?.slices ?? {})) {
    const r = sl.rows as unknown[]
    if (Array.isArray(r) && Array.isArray((r[0] as unknown[])?.[0]) && sl.shape.length >= 3 && r.length > exampleCount) exampleCount = r.length
  }
  const example = Math.max(0, Math.min(Math.floor(state.example ?? 0), exampleCount - 1))
  const sliceRows = (name: string): number[][] | null => {
    const mine = top?.[name]
    if (Array.isArray(mine) && mine.length) return mine as number[][]
    const s = values?.slices?.[name]
    if (!s || !Array.isArray(s.rows) || !s.rows.length) return null
    const rows = s.rows as unknown[]
    return (Array.isArray((rows[0] as unknown[])?.[0]) ? rows[Math.min(example, rows.length - 1)] : rows) as number[][]
  }
  const firstRows = (names: string[]) => { for (const n of names) { const r = sliceRows(n); if (r) return r } return null }
  const firstVec = (names: string[]): number[] | null => { const r = firstRows(names); return r ? (r.length === 1 ? r[0] : r.map((x) => x[0])) : null }
  const num = (v: unknown) => (typeof v !== 'number' || v < -1e8 ? -Infinity : v)
  const barRows = new Map<string, ModelDiagramBarNumbersBlock>()
  /** Bars drawn with the picked head's own columns, not the first head's. */
  const headCols = new Set<string>()
  const put = (key: string, slice: string, kind: ModelDiagramBarNumbersBlock['kind'], size: number, square: boolean, cols?: number, masked = true) => {
    let src = sliceRows(slice)
    // another head's own columns of the queries, keys and values, when the file has them (`attention_heads`)
    const hp = head > 0 && !square ? /^(.+)\.(q|k|v|v_sum)$/.exec(slice) : null
    const hr = hp ? values?.attention_heads?.[hp[1]]?.[String(head)]?.[hp[2] as 'q' | 'k' | 'v' | 'v_sum'] : undefined
    if (hr && hr.length) { src = hr; headCols.add(key) }
    let lastRow: number[] | null = null
    // another head's similarity scores come from `attention_scores` when the file has them; without them its bar is
    // drawn empty, never with the first head's numbers
    if (square && head > 0 && slice.endsWith('.scores')) src = values?.attention_scores?.[attOf(slice)]?.[String(head)] ?? null
    if (square && slice.endsWith('.weights') && (!src || head > 0)) {
      const op = attOf(slice), am = attMap(op, head)
      if (head > 0) src = null
      if (am) src = am.rows
      else {
        // A head whose whole map was not saved: its last row was, at every few tokens.
        const lr = more.attention_last_row?.[op]?.[String(head)], ids = attMap(op, 0)?.ids, every = more.attention_last_row_every ?? 1
        if (lr && ids && ids[ids.length - 1] === allTokens.length - 1) lastRow = ids.map((id) => lr[Math.floor(id / every)] ?? NaN)
      }
    }
    const nC = square ? T : cols ?? modelDiagramColumnsBlock(size || MODEL_DIAGRAM_WINDOW_BLOCK)
    const real = Boolean(src && src.length >= (square ? T : 1) && (src[0]?.length ?? 0) >= nC)
    // A slice may hold fewer rows than there are tokens (chosen rows): the bar then draws the rows it has.
    const nR = real && !square ? Math.min(T, src!.length) : T
    const rows: number[][] = []
    for (let r = 0; r < nR; r++) {
      const row: number[] = []
      for (let c = 0; c < nC; c++) row.push(square && masked && c > r ? -Infinity : real ? num(src![r][c]) : lastRow && r === nR - 1 ? lastRow[c] ?? NaN : NaN)
      rows.push(row)
    }
    barRows.set(key, { rows, kind, size: square ? T : size, real })
  }
  const putCells = (b: ModelDiagramBarPlanBlock) => {
    // Eight heads to a line, each head a 2 x 2 patch: the first four numbers of its square.
    const src = sliceRows(b.slice), per = 8, heads = b.cells!.heads
    const rows: number[][] = Array.from({ length: 2 * Math.ceil(heads / per) }, () => new Array<number>(2 * per).fill(NaN))
    for (let h = 0; h < heads; h++) for (let j = 0; j < 4; j++) {
      const v = src?.[h]?.[j]
      if (typeof v === 'number') rows[2 * Math.floor(h / per) + (j >> 1)][2 * (h % per) + (j & 1)] = v
    }
    barRows.set(b.key, { rows, kind: 'act', size: b.cells!.side, real: Boolean(src) })
  }
  for (const b of plan.bars.values()) if (b.cells) putCells(b); else put(b.key, b.slice, b.kind, b.size, b.square, b.cols, b.masked ?? true)
  for (const s of plan.stops) if (s.pre) put(s.pre, s.pre, 'act', barRows.get(s.key)!.size, false)
  const val = (k: string, t: number, i: number) => barRows.get(k)?.rows[t]?.[i] ?? NaN

  const likeliest = Array.isArray(top?.labels) ? (top!.labels as string[]) : undefined
  /** The word each drawn column stands for, where columns are words; a bar with `cols` draws the most likely ones. */
  const columnNames = (b: ModelDiagramBarPlanBlock) => (b.cols ? likeliest : undefined) ?? more.labels?.[b.slice]

  // The word the network writes next: the most likely token at the last row of this pass.
  const nextWord = likeliest?.[0] ?? (plan.feedback ? more.labels?.[plan.bars.get(plan.feedback)!.slice]?.[0] : undefined) ?? (pass === 0 ? values?.reply : undefined) ?? ''

  /** The heads of a step, for a head picker: offered only where a head changes the drawing, a step that reads or writes a bar drawn one head at a time. */
  const headPicker = (s: ModelDiagramStopPlanBlock): ModelDiagramSceneBlock['heads'] => {
    const op = spec.ops.find((o) => o.id === s.opId)
    if (op?.kind !== 'attention' || (op.heads ?? 1) <= 1 || !headParts(s)) return null
    const saved = Object.keys(values?.attention?.[op.id] ?? {}).map(Number)
    for (const k of Object.keys(more.attention_last_row?.[op.id] ?? {})) if (!saved.includes(Number(k))) saved.push(Number(k))
    return { count: op.heads!, head: Math.min(head, op.heads! - 1), saved: saved.sort((p, q) => p - q) }
  }
  const passes: ModelDiagramSceneBlock['passes'] = values ? { pass, count: passCount, written: tokens.slice(promptLen), next: nextWord } : null
  const examples: ModelDiagramSceneBlock['examples'] = exampleCount > 1 ? { count: exampleCount, index: example } : null

  return {
    /** The words read on this pass, how many of them are the prompt, and how many rows are drawn. */
    tokens, promptLen, rowCount: T,
    batch, passes, examples, nextWord,
    /** The rows the newest token added are tinted. */
    showNew,
    /** The head drawn, from 0, and the bars drawn with that head's own columns. */
    head, headCols, headPicker,
    word, rowName, isPic, columnNames,
    /** A token's row in the word table. */
    tokenId: (r: number) => more.token_ids?.[r],
    /** The mean and spread of each row of a bar, before a norm. */
    rowStats: (slice: string) => more.row_stats?.[slice],
    sliceRows, firstRows, firstVec,
    /** What each bar draws, by its key, and one number of it. */
    barRows, val,
  }
}
