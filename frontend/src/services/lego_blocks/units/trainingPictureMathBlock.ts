// The maths of the training picture, as pure geometry: each operation has one
// picture, and this file turns numbers into that picture's shapes. A share is
// a strip cut into pieces; log is a ladder of e-steps; e^score is a converter
// curve; a slope is a rise-over-run triangle; an average is many small arrows
// added head to tail. Nothing here draws or reads a file.

// ── a share: one strip cut into pieces ──────────────────────────────────────

/** A set of shares: the pieces whose share is known, and one share for all the others. */
export interface ShareSetBlock { shares: Map<number, number>; other: number }

export function shareSetBlock(ids: number[], shares: number[], other?: number): ShareSetBlock {
  const map = new Map<number, number>()
  ids.forEach((id, i) => map.set(id, (map.get(id) ?? 0) + shares[i]))
  const known = [...map.values()].reduce((a, b) => a + b, 0)
  return { shares: map, other: other ?? Math.max(0, 1 - known) }
}

/** All the shares of the menu (as a chosen position records them). */
export function fullShareSetBlock(shares: number[]): ShareSetBlock {
  return { shares: new Map(shares.map((s, id) => [id, s])), other: 0 }
}

export interface ShareStripPieceBlock {
  /** Menu id, or -1 for "every other piece". */
  id: number
  /** Where the counted share sits along the strip, 0 to 1; null when there is no count. */
  counted: [number, number] | null
  /** Where the guessed share sits along the strip, 0 to 1; null when nothing was guessed. */
  guessed: [number, number] | null
  right: boolean
}

/**
 * One strip, cut the same way for the counted and the guessed shares, so the
 * guess can be seen filling the count's outlines. Pieces are ordered by the
 * counted share (largest first), then by the guess for pieces the count does
 * not name, and at most `limit` are named; the rest are one "other" piece.
 */
export function shareStripBlock(input: { counted: ShareSetBlock | null; guessed: ShareSetBlock | null; right: number | null; limit?: number }): ShareStripPieceBlock[] {
  const limit = input.limit ?? 16
  const order: number[] = []
  const add = (set: ShareSetBlock | null) => {
    if (!set) return
    for (const [id] of [...set.shares.entries()].sort((a, b) => b[1] - a[1])) {
      if (order.length >= limit) return
      if (!order.includes(id)) order.push(id)
    }
  }
  add(input.counted)
  add(input.guessed)
  if (input.right !== null && !order.includes(input.right)) order.push(input.right)
  const lay = (set: ShareSetBlock | null) => {
    if (!set) return null
    let x = 0
    const spans = order.map(id => { const w = set.shares.get(id) ?? 0; const span: [number, number] = [x, x + w]; x += w; return span })
    // Every share adds to 1, so the pieces not named fill what is left of the strip.
    const rest: [number, number] = [Math.min(x, 1), 1]
    return { spans, rest }
  }
  const c = lay(input.counted)
  const g = lay(input.guessed)
  const pieces: ShareStripPieceBlock[] = order.map((id, i) => ({ id, counted: c ? c.spans[i] : null, guessed: g ? g.spans[i] : null, right: id === input.right }))
  pieces.push({ id: -1, counted: c ? c.rest : null, guessed: g ? g.rest : null, right: false })
  return pieces
}

// ── log: a ladder of e-steps ────────────────────────────────────────────────

/** How many e-steps down a share is: its loss, −ln(share). */
export const rungsDownBlock = (share: number): number => -Math.log(Math.max(share, 1e-300))
/** e^loss: the number of equally likely pieces the guess is in effect choosing among. */
export const choosingAmongBlock = (loss: number): number => Math.exp(loss)
/** The ladder's whole rungs, 0..n, each with the share it stands for (e^-k). */
export function ladderRungsBlock(n: number): { k: number; share: number }[] {
  return Array.from({ length: n + 1 }, (_, k) => ({ k, share: Math.exp(-k) }))
}

// ── e^score: the converter curve ────────────────────────────────────────────

/**
 * Scores recovered from shares. A share is e^score over the total, so the
 * score is ln(share) plus one shift shared by every piece; only the gaps
 * matter, so the top score is put at `top`.
 */
export function scoresFromSharesBlock(shares: number[], top = 2): number[] {
  const max = Math.max(...shares.map(s => Math.log(Math.max(s, 1e-300))))
  return shares.map(s => Math.log(Math.max(s, 1e-300)) - max + top)
}

export function converterCurveBlock(from: number, to: number, n = 64): [number, number][] {
  return Array.from({ length: n + 1 }, (_, i) => { const s = from + ((to - from) * i) / n; return [s, Math.exp(s)] })
}

// ── the gap: the bowl and the proportional score ────────────────────────────

/**
 * Two outcomes, the right piece with counted share c and everything else:
 * the average log loss of guessing q, −(c·ln q + (1−c)·ln(1−q)). Its lowest
 * point is at q = c, which is why scoring only the right piece learns the counts.
 */
export const bowlLossBlock = (c: number, q: number): number => -(c * Math.log(Math.max(q, 1e-12)) + (1 - c) * Math.log(Math.max(1 - q, 1e-12)))
/** The proportional score: reward the share given to what came. Its best is at q = 0 or 1, betting on the favourite. */
export const proportionalScoreBlock = (c: number, q: number): number => c * q + (1 - c) * (1 - q)
export function curveOverSharesBlock(f: (q: number) => number, n = 80): [number, number][] {
  return Array.from({ length: n + 1 }, (_, i) => { const q = 0.005 + (0.99 * i) / n; return [q, f(q)] })
}

// ── a slope: rise over run; the chain rule: triangles multiplied ────────────

/** The slope on each score of one position: share − 1 on the right piece, share on every other. */
export const scoreSlopesBlock = (shares: number[], right: number): number[] => shares.map((s, id) => (id === right ? s - 1 : s))

/** The largest gap between recorded and derived score slopes. */
export function scoreSlopeGapBlock(recorded: number[], shares: number[], right: number): number {
  const derived = scoreSlopesBlock(shares, right)
  return recorded.reduce((gap, r, i) => Math.max(gap, Math.abs(r - derived[i])), 0)
}

export interface TableGroupSizeBlock { group: string; slope: number; change: number; weight: number; tables: number }

/** Sizes by group (each block, the piece table, the final norm): root of the sum of squares of its tables' sizes. */
export function groupTableSizesBlock(tables: { table: string; slope_size: number | null; change_size: number | null; weight_size: number | null }[], groupOf: (table: string) => string): TableGroupSizeBlock[] {
  const groups = new Map<string, TableGroupSizeBlock>()
  for (const t of tables) {
    const key = groupOf(t.table)
    const g = groups.get(key) ?? { group: key, slope: 0, change: 0, weight: 0, tables: 0 }
    g.slope += (t.slope_size ?? 0) ** 2
    g.change += (t.change_size ?? 0) ** 2
    g.weight += (t.weight_size ?? 0) ** 2
    g.tables++
    groups.set(key, g)
  }
  return [...groups.values()].map(g => ({ ...g, slope: Math.sqrt(g.slope), change: Math.sqrt(g.change), weight: Math.sqrt(g.weight) }))
}

/** A size on a log scale between `low` and `high`, as 0..1 (for the brightness of the backward pulse). */
export function logLevelBlock(value: number, low: number, high: number): number {
  if (!(value > 0)) return 0
  const t = (Math.log10(value) - Math.log10(low)) / (Math.log10(high) - Math.log10(low))
  return Math.min(1, Math.max(0, t))
}

// ── an average: many small arrows adding into one ───────────────────────────

/**
 * Each scored piece's own slope on one weight, laid head to tail. Returns the
 * running sums (at most `points` of them, evenly picked, last one exact), the
 * total and the average (the total over the number of pieces).
 */
export function averagingWalkBlock(each: number[], points = 600): { sums: number[]; at: number[]; total: number; average: number; count: number } {
  const sums: number[] = []
  const at: number[] = []
  let total = 0
  const every = Math.max(1, Math.ceil(each.length / points))
  each.forEach((v, i) => {
    total += v
    if (i % every === 0 || i === each.length - 1) { sums.push(total); at.push(i + 1) }
  })
  return { sums, at, total, average: each.length ? total / each.length : 0, count: each.length }
}

// ── arrows: their shadow in 3D ──────────────────────────────────────────────

/** Turn a 3D point by yaw (about the vertical) then pitch, and drop it onto the screen: [x, y, depth]. */
export function projectArrowBlock(p: [number, number, number], yaw: number, pitch: number): [number, number, number] {
  const [x, y, z] = p
  const cx = Math.cos(yaw), sx = Math.sin(yaw)
  const x1 = cx * x + sx * z
  const z1 = -sx * x + cx * z
  const cp = Math.cos(pitch), sp = Math.sin(pitch)
  const y2 = cp * y - sp * z1
  const z2 = sp * y + cp * z1
  return [x1, y2, z2]
}

/** One arrow's shadow on another: the length of a along b's direction, and the point it lands on. */
export function shadowOnBlock(a: [number, number, number], b: [number, number, number]): { length: number; foot: [number, number, number] } {
  const bb = b[0] * b[0] + b[1] * b[1] + b[2] * b[2]
  if (bb === 0) return { length: 0, foot: [0, 0, 0] }
  const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const t = dot / bb
  return { length: dot / Math.sqrt(bb), foot: [b[0] * t, b[1] * t, b[2] * t] }
}

// ── the loss curve on a log step axis ───────────────────────────────────────

/** Where a step sits along a log axis from step 0 to `last`, 0..1. Step 0 sits at 0. */
export const logStepXBlock = (step: number, last: number): number => Math.log10(step + 1) / Math.log10(last + 1)

/**
 * A long series thinned for drawing: on a log step axis the early points are
 * far apart and the late ones crowd, so it keeps one point (the mean) per
 * `buckets`-th of the axis.
 */
export function thinOnLogAxisBlock(points: [number, number][], last: number, buckets = 240): [number, number][] {
  const out: [number, number][] = []
  let bucket = -1
  let sumStep = 0, sumValue = 0, n = 0
  const flush = () => { if (n) out.push([sumStep / n, sumValue / n]); sumStep = 0; sumValue = 0; n = 0 }
  for (const [step, value] of points) {
    const b = Math.floor(logStepXBlock(step, last) * buckets)
    if (b !== bucket) { flush(); bucket = b }
    sumStep += step; sumValue += value; n++
  }
  flush()
  return out
}

// ── numbers as the picture prints them ──────────────────────────────────────

export function formatShareBlock(share: number): string {
  if (share >= 0.995) return share >= 0.99995 ? '100%' : `${(share * 100).toFixed(2)}%`
  if (share >= 0.1) return `${Math.round(share * 100)}%`
  if (share >= 0.001) return `${(share * 100).toFixed(1)}%`
  if (share <= 0) return '0%'
  return `1 in ${formatCountBlock(Math.round(1 / share))}`
}

export function formatCountBlock(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(n >= 1e10 ? 0 : 1)}B`
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M`
  if (n >= 1e4) return `${Math.round(n / 1e3)}k`
  return n.toLocaleString('en-US')
}

export function formatStepBlock(step: number): string {
  return step.toLocaleString('en-US')
}
