// Addresses and overlays: how data from outside a model is drawn on the model itself.
//
// A drawn model is a part of larger drawings (a training run draws one inside its loop). For the
// larger drawing to put its own numbers on the model's parts, every part needs a name it can be
// found by. The names are the model file's own ids: an op's id, a tensor's id. An anchor is where
// that part stands in a laid-out scene; an overlay is a list of numbers, each addressed to an id.
import type { ModelDiagramColBlock, ModelDiagramSceneBlock, ModelDiagramVec3Block } from './modelDiagramSceneBlock'

/** Where one part of a drawn model stands: an op (at its unit) or a tensor (at its grid), by the id the model file gives it. */
export interface ModelDiagramAnchorBlock { id: string; kind: 'op' | 'tensor'; p: ModelDiagramVec3Block; /** The stop that shows this part. */ stop: string }

/** Every addressable part of a laid-out scene. Works on a scene that has been moved or shrunk, since it reads the scene's own places. */
export function modelDiagramAnchorsBlock(scene: ModelDiagramSceneBlock): ModelDiagramAnchorBlock[] {
  const out: ModelDiagramAnchorBlock[] = [], seen = new Set<string>()
  const stopOf = new Map(scene.stops.map((st) => [st.id, st]))
  for (const sp of scene.sprites) {
    const st = stopOf.get(sp.stop)
    if (!st || seen.has(`op ${st.opId}`)) continue
    seen.add(`op ${st.opId}`); out.push({ id: st.opId, kind: 'op', p: sp.p, stop: st.id })
  }
  for (const g of scene.grids) {
    if (seen.has(`tensor ${g.key}`)) continue
    seen.add(`tensor ${g.key}`); out.push({ id: g.key, kind: 'tensor', p: [g.cx, g.cy, 0], stop: g.pick?.stop ?? '' })
  }
  return out
}

/** Numbers to draw on a model, each addressed to one of its parts. A level is 0 to 1. */
export interface ModelDiagramOverlayBlock {
  color: ModelDiagramColBlock
  /** Overlays drawn together stand side by side at each part: this one's place among them, from 0. */
  slot: number
  /** How many overlays are drawn together. */
  slots: number
  marks: { at: string; level: number }[]
}

/**
 * Draw an overlay on a scene: one column per mark, over the part it is addressed to, the marks of one
 * part side by side. `k` is the scene's size against a model drawn alone. Returns the addresses that
 * were not found, so the caller can say what could not be placed and never drops a number silently.
 */
export function paintModelDiagramOverlayBlock(scene: ModelDiagramSceneBlock, anchors: ModelDiagramAnchorBlock[], overlay: ModelDiagramOverlayBlock, k = 1): string[] {
  const where = new Map(anchors.map((a) => [a.id, a])), missing: string[] = []
  const byPart = new Map<string, number[]>()
  for (const m of overlay.marks) { if (!where.has(m.at)) { missing.push(m.at); continue } const l = byPart.get(m.at) ?? []; l.push(m.level); byPart.set(m.at, l) }
  for (const [id, levels] of byPart) {
    const a = where.get(id)!, n = levels.length * overlay.slots, pitch = 1.0 * k
    levels.forEach((level, j) => {
      const x = a.p[0] + (j * overlay.slots + overlay.slot - (n - 1) / 2) * pitch, lv = Math.max(0, Math.min(1, level)), h = (0.4 + lv * 7) * k
      scene.slabs.push({ c: [x, a.p[1] + 1.5 * k + h / 2, a.p[2] + 0.6 * k], w: 0.8 * k, h, d: 0.8 * k, color: ['tile', overlay.color as string, 0.25 + 0.75 * lv], opacity: 1, edge: overlay.color, edgeOpacity: 0.9, pick: { stop: a.stop } })
    })
  }
  return missing
}
