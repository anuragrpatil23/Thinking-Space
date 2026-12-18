// The worker that runs a drawing's transformer, so the page keeps drawing
// while it thinks. Bundled by scripts/bundle-cli.mjs into a script the
// transformer part starts as a worker. Messages:
//   { load: string (base64) | ArrayBuffer }       -> { loaded: config, about } or { error }
//   { id, forward: ids, keep }                    -> { id, trace } (arrays transferred)
//   { id, generate: ids, end, max }               -> { id, ids }

import { readDrawingWeightsBlock } from '../units/drawingWeightsBlock'
import { createTransformerRunBlock, type TransformerKeepBlock, type TransformerRunBlock, type TransformerTraceBlock } from '../units/transformerRunBlock'

let run: TransformerRunBlock | null = null
const post = (m: unknown, transfer: Transferable[] = []) => (self as unknown as { postMessage: (m: unknown, t: Transferable[]) => void }).postMessage(m, transfer)

self.onmessage = (e: MessageEvent) => {
  const m = e.data as { load?: string | ArrayBuffer; id?: number; forward?: number[]; keep?: TransformerKeepBlock[]; generate?: number[]; end?: number; max?: number }
  try {
    if (m.load !== undefined) {
      const bytes = typeof m.load === 'string' ? Uint8Array.from(atob(m.load), (c) => c.charCodeAt(0)) : new Uint8Array(m.load)
      const w = readDrawingWeightsBlock(bytes)
      run = createTransformerRunBlock(w.config, w.get)
      post({ loaded: w.config, about: w.about })
      return
    }
    if (!run) throw new Error('The weights are not loaded.')
    if (m.forward) {
      const trace = run.forward(m.forward, m.keep ?? [])
      const out: Transferable[] = [trace.logits.buffer]
      for (const k of ['mlp', 'z', 'head_out', 'pattern', 'mid', 'resid', 'lens'] as const) for (const a of (trace[k] as Float32Array[] | undefined) ?? []) out.push(a.buffer)
      if (trace.pre) out.push(trace.pre.buffer)
      post({ id: m.id, trace: trace satisfies TransformerTraceBlock }, out)
    } else if (m.generate) post({ id: m.id, ids: run.generate(m.generate, { end: m.end ?? -1, max: m.max ?? 100 }) })
  } catch (err) { post({ id: m.id, error: (err as Error).message }) }
}
