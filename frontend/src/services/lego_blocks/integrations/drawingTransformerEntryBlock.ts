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
  const ready = () => (loading ??= new Promise<boolean>((resolve) => {
    const el = [...document.querySelectorAll(`script[${DRAWING_WEIGHTS_ATTR}]`)].find((e) => e.getAttribute(DRAWING_WEIGHTS_ATTR) === o.name)
    const load = o.weights instanceof ArrayBuffer ? o.weights : el?.textContent?.trim()
    if (!load) { resolve(false); return }
    worker = new Worker(URL.createObjectURL(new Blob([__THINKSPC_TRANSFORMER_WORKER__], { type: 'text/javascript' })))
    worker.onmessage = (e: MessageEvent) => {
      const m = e.data as { loaded?: TransformerConfigBlock; about?: DrawingWeightsAboutBlock; id?: number; error?: string; trace?: unknown; ids?: unknown }
      if (m.loaded) { config = m.loaded; about = m.about ?? null; resolve(true); return }
      if (m.id === undefined) { if (m.error) { console.error(`kit.transformer: ${m.error}`); resolve(false) } return }
      const w = waiting.get(m.id); waiting.delete(m.id)
      if (m.error) w?.no(new Error(m.error)); else w?.ok(m.trace ?? m.ids)
    }
    worker.postMessage({ load }, typeof load === 'string' ? [] : [load])
    // the page's copy of the text is no longer needed once the worker has it
    if (el) el.textContent = ''
  }))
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

const part = { open }
export type DrawingTransformerPart = typeof part
;(window as unknown as { __thinkspcDrawingTransformer: DrawingTransformerPart }).__thinkspcDrawingTransformer = part
