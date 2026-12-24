// What a click on a model diagram meant: a tile of a grid, or a slab or surface that stands for something.
import * as THREE from 'three'
import type { ModelDiagramObjectsStateBlock } from './modelDiagramObjectsBlock'
import type { ModelDiagramSceneBlock } from './modelDiagramSceneBlock'

export type ModelDiagramPickBlock =
  | { grid: ModelDiagramSceneBlock['grids'][number]; row: number; col: number }
  | { slab: NonNullable<ModelDiagramSceneBlock['slabs'][number]['pick']> }

const corner = new THREE.Vector3()

export function pickModelDiagramBlock(
  ray: THREE.Raycaster, state: ModelDiagramObjectsStateBlock, scene: ModelDiagramSceneBlock,
): ModelDiagramPickBlock | null {
  const hit = state.tiles ? ray.intersectObject(state.tiles)[0] : undefined
  if (state.pickable.length || state.pickSheets.length) {
    // the nearest clickable slab or surface, unless a tile stands in front of it
    const near = [
      ...state.pickable.flatMap(({ mesh, slabs }) => ray.intersectObject(mesh).map((h) => ({ d: h.distance, pick: slabs[h.instanceId ?? -1]?.pick }))),
      ...state.pickSheets.flatMap(({ mesh, pick, of }) => ray.intersectObject(mesh).map((h) => {
        // which height the click was nearest: the nearest corner of the triangle that was hit
        const pos = (mesh.geometry as THREE.BufferGeometry).getAttribute('position')
        let best = -1, bestD = Infinity
        if (h.face) for (const n of [h.face.a, h.face.b, h.face.c]) { const dd = corner.fromBufferAttribute(pos as THREE.BufferAttribute, n).distanceToSquared(h.point); if (dd < bestD) { bestD = dd; best = n } }
        const sel = pick.sel && best >= 0 ? { key: pick.sel.key, value: of[best] } : undefined
        return { d: h.distance, pick: { stop: pick.stop, ...(sel ? { sel } : {}) } as NonNullable<ModelDiagramSceneBlock['slabs'][number]['pick']> | undefined }
      })),
    ].filter((h) => h.pick).sort((a, b) => a.d - b.d)[0]
    if (near?.pick && !(hit && hit.distance < near.d)) return { slab: near.pick }
  }
  if (!hit || hit.instanceId === undefined) return null
  let g = 0
  while (g + 1 < state.tileStarts.length && state.tileStarts[g + 1] <= hit.instanceId) g++
  const grid = scene.grids[g], k = hit.instanceId - state.tileStarts[g]
  return { grid, row: Math.floor(k / grid.nC), col: k % grid.nC }
}
