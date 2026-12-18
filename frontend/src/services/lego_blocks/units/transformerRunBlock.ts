// A plain transformer run in JavaScript, with everything inside it kept: the
// kind of small model a drawing shows working (pre-norm LayerNorm blocks,
// rotary positions, a GELU MLP of 4 x width, tied input and output tables, no
// biases in the linear maps; Learn-AI's math-world model.py). Float32 numbers,
// one sequence at a time. Pure: the weights come in as arrays, numbers go out.
// A drawing runs it in a worker (drawingTransformerWorkerBlock), so drawing is
// never held up.

export interface TransformerConfigBlock { vocab: number; n_layer: number; d: number; n_head: number; eps?: number; base?: number }

/** The weights by their names in the checkpoint: embed.weight, blocks.<i>.n1.weight ..., norm.weight, norm.bias. */
export type TransformerWeightsBlock = (name: string) => Float32Array

export type TransformerKeepBlock = 'mlp' | 'z' | 'head_out' | 'pattern' | 'mid' | 'resid' | 'pre' | 'lens'

/** Everything a pass kept, per layer, each in row order: T rows of the named width. */
export interface TransformerTraceBlock {
  T: number
  logits: Float32Array                 // T x vocab
  pre?: Float32Array                   // T x d
  mlp?: Float32Array[]                 // T x 4d, after GELU
  z?: Float32Array[]                   // T x head x hd, each head's output before the out matrix
  head_out?: Float32Array[]            // T x head x d, what each head adds to the stream
  pattern?: Float32Array[]             // head x T x T, after softmax: how much `to` looks at `from`
  mid?: Float32Array[]                 // T x d, after attention
  resid?: Float32Array[]               // T x d, after the block
  lens?: Float32Array[]                // T x vocab: the stream after each block read through the final norm and the output table
}

// erf from erfc to a fractional error under 1.2e-7 (Numerical Recipes' erfcc): ample for float32
function erf(x: number): number {
  const z = Math.abs(x), t = 1 / (1 + 0.5 * z)
  const c = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))))
  return x >= 0 ? 1 - c : c - 1
}
const gelu = (x: number) => 0.5 * x * (1 + erf(x / Math.SQRT2))

/** y[r] = W x[r] for each of R rows: W is out x in, row major (a torch Linear's weight). */
function linear(x: Float32Array, R: number, W: Float32Array, nin: number, nout: number): Float32Array {
  const y = new Float32Array(R * nout)
  for (let r = 0; r < R; r++) {
    const xo = r * nin, yo = r * nout
    for (let o = 0; o < nout; o++) {
      const wo = o * nin
      let s0 = 0, s1 = 0, s2 = 0, s3 = 0, i = 0
      for (; i + 3 < nin; i += 4) { s0 += x[xo + i] * W[wo + i]; s1 += x[xo + i + 1] * W[wo + i + 1]; s2 += x[xo + i + 2] * W[wo + i + 2]; s3 += x[xo + i + 3] * W[wo + i + 3] }
      for (; i < nin; i++) s0 += x[xo + i] * W[wo + i]
      y[yo + o] = s0 + s1 + s2 + s3
    }
  }
  return y
}

function layerNorm(x: Float32Array, R: number, d: number, w: Float32Array, b: Float32Array, eps: number): Float32Array {
  const y = new Float32Array(R * d)
  for (let r = 0; r < R; r++) {
    const o = r * d
    let mean = 0; for (let i = 0; i < d; i++) mean += x[o + i]; mean /= d
    let v = 0; for (let i = 0; i < d; i++) { const t = x[o + i] - mean; v += t * t } v /= d
    const k = 1 / Math.sqrt(v + eps)
    for (let i = 0; i < d; i++) y[o + i] = (x[o + i] - mean) * k * w[i] + b[i]
  }
  return y
}

export interface TransformerRunBlock {
  config: TransformerConfigBlock
  /** One pass over the whole sequence, keeping what is asked for. */
  forward(ids: number[], keep?: TransformerKeepBlock[]): TransformerTraceBlock
  /** Greedy: the most likely next piece, again and again, until `end` or `max` new pieces. Returns the new ids only. */
  generate(ids: number[], o: { end: number; max: number }): number[]
}

export function createTransformerRunBlock(config: TransformerConfigBlock, weight: TransformerWeightsBlock): TransformerRunBlock {
  const { vocab, n_layer: L, d, n_head: H } = config, hd = d / H, eps = config.eps ?? 1e-5, base = config.base ?? 10000
  const W = (n: string) => weight(n)
  const embed = W('embed.weight')
  const blocks = Array.from({ length: L }, (_, i) => ({
    n1w: W(`blocks.${i}.n1.weight`), n1b: W(`blocks.${i}.n1.bias`), n2w: W(`blocks.${i}.n2.weight`), n2b: W(`blocks.${i}.n2.bias`),
    qkv: W(`blocks.${i}.attn.qkv.weight`), out: W(`blocks.${i}.attn.out.weight`), up: W(`blocks.${i}.up.weight`), down: W(`blocks.${i}.down.weight`),
  }))
  const nw = W('norm.weight'), nb = W('norm.bias')
  const inv = Float64Array.from({ length: hd / 2 }, (_, j) => 1 / base ** ((2 * j) / hd))
  const rotate = (v: Float32Array, at: number, pos: number) => {
    for (let j = 0; j < hd / 2; j++) {
      const f = Math.fround(pos * Math.fround(inv[j])), c = Math.fround(Math.cos(f)), s = Math.fround(Math.sin(f))
      const a = v[at + 2 * j], b = v[at + 2 * j + 1]
      v[at + 2 * j] = a * c - b * s; v[at + 2 * j + 1] = a * s + b * c
    }
  }
  const logitsOf = (x: Float32Array, R: number) => linear(layerNorm(x, R, d, nw, nb, eps), R, embed, d, vocab)

  // keys and values of every layer, for generation; `pos` rows are written
  const step = (ids: number[], start: number, cache: { k: Float32Array[]; v: Float32Array[] } | null, keep: Set<TransformerKeepBlock>): TransformerTraceBlock & { x: Float32Array } => {
    const T = ids.length, tr: TransformerTraceBlock = { T, logits: new Float32Array(0) }
    let x = new Float32Array(T * d)
    ids.forEach((id, r) => x.set(embed.subarray(id * d, id * d + d), r * d))
    if (keep.has('pre')) tr.pre = x.slice()
    for (const k of ['mlp', 'z', 'head_out', 'pattern', 'mid', 'resid'] as const) if (keep.has(k)) tr[k] = []
    const scale = 1 / Math.sqrt(hd)
    for (let l = 0; l < L; l++) {
      const b = blocks[l]
      const qkv = linear(layerNorm(x, T, d, b.n1w, b.n1b, eps), T, b.qkv, d, 3 * d)
      // q, k, v laid out per row as [3][head][hd]
      for (let r = 0; r < T; r++) for (let h = 0; h < H; h++) { rotate(qkv, r * 3 * d + h * hd, start + r); rotate(qkv, r * 3 * d + d + h * hd, start + r) }
      const N = start + T
      let K: Float32Array, V: Float32Array
      if (cache) {
        for (let r = 0; r < T; r++) { cache.k[l].set(qkv.subarray(r * 3 * d + d, r * 3 * d + 2 * d), (start + r) * d); cache.v[l].set(qkv.subarray(r * 3 * d + 2 * d, r * 3 * d + 3 * d), (start + r) * d) }
        K = cache.k[l]; V = cache.v[l]
      } else {
        K = new Float32Array(T * d); V = new Float32Array(T * d)
        for (let r = 0; r < T; r++) { K.set(qkv.subarray(r * 3 * d + d, r * 3 * d + 2 * d), r * d); V.set(qkv.subarray(r * 3 * d + 2 * d, r * 3 * d + 3 * d), r * d) }
      }
      const z = new Float32Array(T * d), pat = keep.has('pattern') ? new Float32Array(H * T * N) : null
      const att = new Float32Array(N)
      for (let h = 0; h < H; h++) for (let r = 0; r < T; r++) {
        const qo = r * 3 * d + h * hd, upto = start + r
        let m = -Infinity
        for (let c = 0; c <= upto; c++) { let s = 0; const ko = c * d + h * hd; for (let i = 0; i < hd; i++) s += qkv[qo + i] * K[ko + i]; s *= scale; att[c] = s; if (s > m) m = s }
        let sum = 0
        for (let c = 0; c <= upto; c++) { att[c] = Math.exp(att[c] - m); sum += att[c] }
        const zo = r * d + h * hd
        for (let c = 0; c <= upto; c++) {
          const p = att[c] / sum, vo = c * d + h * hd
          if (pat) pat[(h * T + r) * N + c] = p
          for (let i = 0; i < hd; i++) z[zo + i] += p * V[vo + i]
        }
      }
      if (pat) tr.pattern!.push(pat)
      if (tr.z) tr.z.push(z.slice())
      if (tr.head_out) {
        // what each head adds: its slice of z through its columns of the out matrix
        const ho = new Float32Array(T * H * d)
        for (let r = 0; r < T; r++) for (let h = 0; h < H; h++) for (let o = 0; o < d; o++) {
          let s = 0; const wo = o * d + h * hd, zo = r * d + h * hd
          for (let i = 0; i < hd; i++) s += b.out[wo + i] * z[zo + i]
          ho[(r * H + h) * d + o] = s
        }
        tr.head_out.push(ho)
      }
      const a = linear(z, T, b.out, d, d)
      for (let i = 0; i < x.length; i++) x[i] += a[i]
      if (tr.mid) tr.mid.push(x.slice())
      const u = linear(layerNorm(x, T, d, b.n2w, b.n2b, eps), T, b.up, d, 4 * d)
      for (let i = 0; i < u.length; i++) u[i] = gelu(u[i])
      if (tr.mlp) tr.mlp.push(u)
      const dn = linear(u, T, b.down, 4 * d, d)
      x = x.slice(); for (let i = 0; i < x.length; i++) x[i] += dn[i]
      if (tr.resid) tr.resid.push(x.slice())
      if (keep.has('lens')) (tr.lens ??= []).push(logitsOf(x, T))
    }
    return { ...tr, x }
  }

  return {
    config,
    forward(ids, keep = []) {
      const t = step(ids, 0, null, new Set(keep))
      const { x, ...trace } = t
      trace.logits = logitsOf(x, ids.length)
      return trace
    },
    generate(ids, o) {
      const room = ids.length + o.max + 1, cache = { k: Array.from({ length: L }, () => new Float32Array(room * d)), v: Array.from({ length: L }, () => new Float32Array(room * d)) }
      const out: number[] = []
      let t = step(ids, 0, cache, new Set()), at = ids.length
      for (let n = 0; n < o.max; n++) {
        const lg = logitsOf(t.x.subarray((t.T - 1) * d, t.T * d), 1)
        let best = 0; for (let i = 1; i < vocab; i++) if (lg[i] > lg[best]) best = i
        if (best === o.end) break
        out.push(best)
        t = step([best], at, cache, new Set()); at++
      }
      return out
    },
  }
}
