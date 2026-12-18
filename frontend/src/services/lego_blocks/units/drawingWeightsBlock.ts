// A model's weights as a drawing carries them: 'TSW1', the header's length, a
// header (the model's config, where the weights came from, each tensor's name,
// shape and place), then the numbers as 16-bit floats (half the room of the
// checkpoint's 32-bit ones). Pure.

import type { TransformerConfigBlock } from './transformerRunBlock'

export interface DrawingWeightsAboutBlock {
  model: string
  /** The checkpoint it was read from, as `<repo>:<path>`. */
  source: string
  /** sha256 of that checkpoint file. */
  sha256: string
}

interface Head { config: TransformerConfigBlock; about: DrawingWeightsAboutBlock; dtype: 'float16'; tensors: { name: string; shape: number[]; at: number; n: number }[] }

const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer)
/** float32 to the nearest float16, ties to even. */
export function toHalfBlock(x: number): number {
  f32[0] = x
  const b = u32[0], s = (b >>> 16) & 0x8000, e = (b >>> 23) & 0xff, m = b & 0x7fffff
  if (e === 0xff) return s | 0x7c00 | (m ? 0x200 : 0)
  const E = e - 112
  if (E >= 31) return s | 0x7c00
  if (E <= 0) {
    if (E < -10) return s
    const mm = m | 0x800000, shift = 14 - E, h = mm >> shift, rest = mm & ((1 << shift) - 1), halfway = 1 << (shift - 1)
    return s | (rest > halfway || (rest === halfway && h & 1) ? h + 1 : h)
  }
  const h = s | (E << 10) | (m >> 13), rest = m & 0x1fff
  return rest > 0x1000 || (rest === 0x1000 && h & 1) ? h + 1 : h
}
export function fromHalfBlock(h: number): number {
  const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 0x1f, m = h & 0x3ff
  return e === 0 ? s * m * 2 ** -24 : e === 31 ? (m ? NaN : s * Infinity) : s * (1 + m / 1024) * 2 ** (e - 15)
}

export function packDrawingWeightsBlock(config: TransformerConfigBlock, about: DrawingWeightsAboutBlock, tensors: Record<string, { shape: number[]; data: Float32Array }>): Uint8Array {
  const list: Head['tensors'] = []
  let at = 0
  for (const [name, t] of Object.entries(tensors)) { list.push({ name, shape: t.shape, at, n: t.data.length }); at += t.data.length }
  const head = new TextEncoder().encode(JSON.stringify({ config, about, dtype: 'float16', tensors: list } satisfies Head))
  const pad = (8 + head.length) % 2
  const out = new Uint8Array(8 + head.length + pad + at * 2)
  out.set(new TextEncoder().encode('TSW1')); new DataView(out.buffer).setUint32(4, head.length + pad, true); out.set(head, 8)
  if (pad) out[8 + head.length] = 32
  const h = new Uint16Array(out.buffer, 8 + head.length + pad, at)
  for (const t of list) { const x = tensors[t.name].data; for (let i = 0; i < t.n; i++) h[t.at + i] = toHalfBlock(x[i]) }
  return out
}

/** The weights, each tensor turned back to float32 the first time it is asked for. */
export function readDrawingWeightsBlock(bytes: Uint8Array): { config: TransformerConfigBlock; about: DrawingWeightsAboutBlock; get: (name: string) => Float32Array; names: string[] } {
  if (new TextDecoder().decode(bytes.subarray(0, 4)) !== 'TSW1') throw new Error('These are not a drawing\'s weights.')
  const n = new DataView(bytes.buffer, bytes.byteOffset).getUint32(4, true)
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + n))) as Head
  const body = bytes.slice(8 + n), h = new Uint16Array(body.buffer, 0, body.length / 2)
  const table = new Float32Array(65536)
  for (let i = 0; i < 65536; i++) table[i] = fromHalfBlock(i)
  const by = new Map(head.tensors.map((t) => [t.name, t])), done = new Map<string, Float32Array>()
  return {
    config: head.config, about: head.about, names: head.tensors.map((t) => t.name),
    get(name) {
      let x = done.get(name)
      if (x) return x
      const t = by.get(name)
      if (!t) throw new Error(`The weights have no ${name}.`)
      x = new Float32Array(t.n)
      for (let i = 0; i < t.n; i++) x[i] = table[h[t.at + i]]
      done.set(name, x)
      return x
    },
  }
}
