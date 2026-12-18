// The transformer part of the drawing kit: `kit.transformer({ name })` runs a
// small model in a worker, from the weights build put in the page (a page made
// with `build --standalone`) or given as bytes. Put in by build only where a
// page uses it. No three.js, no server.

import type { DrawingWeightsAboutBlock } from '../units/drawingWeightsBlock'
import type { TransformerConfigBlock, TransformerKeepBlock, TransformerTraceBlock } from '../units/transformerRunBlock'

declare const __THINKSPC_TRANSFORMER_WORKER__: string

export const DRAWING_WEIGHTS_ATTR = 'data-drawing-weights'

export interface DrawingTransformer {
  /** True once the weights are loaded; false when this page has none (then ask a server, or the recorded answers). */
  ready: () => Promise<boolean>
  config: () => TransformerConfigBlock | null
  about: () => DrawingWeightsAboutBlock | null
  forward: (ids: number[], keep?: TransformerKeepBlock[]) => Promise<TransformerTraceBlock>
  generate: (ids: number[], o: { end: number; max: number }) => Promise<number[]>
}

/** `weights`: where build reads them (`<repo>:<path>`), or the weights themselves as bytes. */
function open(o: { name: string; weights?: string | ArrayBuffer }): DrawingTransformer {
  let worker: Worker | null = null, config: TransformerConfigBlock | null = null, about: DrawingWeightsAboutBlock | null = null, n = 0
  const waiting = new Map<number, { ok: (v: unknown) => void; no: (e: Error) => void }>()
  let loading: Promise<boolean> | null = null
  const start = (load: string | ArrayBuffer) => new Promise<boolean>((resolve) => {
    worker?.terminate()
    worker = new Worker(URL.createObjectURL(new Blob([__THINKSPC_TRANSFORMER_WORKER__], { type: 'text/javascript' })))
    worker.onmessage = (e: MessageEvent) => {
      const m = e.data as { loaded?: TransformerConfigBlock; about?: DrawingWeightsAboutBlock; id?: number; error?: string; trace?: unknown; ids?: unknown }
      if (m.loaded) { config = m.loaded; about = m.about ?? null; resolve(true); return }
      if (m.id === undefined) { if (m.error) { console.error(`kit.transformer: ${m.error}`); resolve(false) } return }
      const w = waiting.get(m.id); waiting.delete(m.id)
      if (m.error) w?.no(new Error(m.error)); else w?.ok(m.trace ?? m.ids)
    }
    worker.postMessage({ load }, typeof load === 'string' ? [] : [load])
  })
  const ready = () => (loading ??= (() => {
    const el = [...document.querySelectorAll(`script[${DRAWING_WEIGHTS_ATTR}]`)].find((e) => e.getAttribute(DRAWING_WEIGHTS_ATTR) === o.name)
    const load = o.weights instanceof ArrayBuffer ? o.weights : el?.textContent?.trim()
    if (!load) return Promise.resolve(false)
    // the page's copy of the text is no longer needed once the worker has it
    if (el) el.textContent = ''
    return start(load)
  })())
  // in the desktop app, once the person has allowed it, the app hands the weights over (useDrawingWeightsBlock)
  given.set(o.name, (bytes) => {
    if (config) return
    loading = start(bytes)
    void loading.then((ok) => { if (ok) dispatchEvent(new CustomEvent('drawing-weights', { detail: o.name })) })
  })
  const call = <T>(msg: Record<string, unknown>) => ready().then((ok) => {
    if (!ok || !worker) throw new Error(`The model ${o.name} is not in this page.`)
    const id = ++n
    return new Promise<T>((ok2, no) => { waiting.set(id, { ok: ok2 as (v: unknown) => void, no }); worker!.postMessage({ id, ...msg }) })
  })
  return {
    ready, config: () => config, about: () => about,
    forward: (ids, keep = []) => call<TransformerTraceBlock>({ forward: ids, keep }),
    generate: (ids, g) => call<number[]>({ generate: ids, end: g.end, max: g.max }),
  }
}

// slices of weights from the app, put together per model; anything malformed is dropped
const given = new Map<string, (bytes: ArrayBuffer) => void>()
const slices = new Map<string, string[]>()
;(window as unknown as { __drawingWeightsIn: unknown }).__drawingWeightsIn = (name: unknown, index: unknown, count: unknown, base64: unknown) => {
  if (typeof name !== 'string' || !given.has(name) || !Number.isInteger(index) || !Number.isInteger(count) || typeof base64 !== 'string') return
  const i = index as number, n = count as number
  if (i < 0 || i >= n || n > 4096) return
  const got = i === 0 ? [] : slices.get(name)
  if (!got || got.length !== i) { slices.delete(name); return }
  got.push(base64); slices.set(name, got)
  if (got.length < n) return
  slices.delete(name)
  const parts = got.map((b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0)))
  const all = new Uint8Array(parts.reduce((a, p) => a + p.length, 0))
  let at = 0; for (const p of parts) { all.set(p, at); at += p.length }
  given.get(name)!(all.buffer)
}

const part = { open }
export type DrawingTransformerPart = typeof part
;(window as unknown as { __thinkspcDrawingTransformer: DrawingTransformerPart }).__thinkspcDrawingTransformer = part
