// Part of the drawing kit (drawingKitBlock.ts): where things are, and many
// beads, rods and tubes drawn at once. Every function takes the page's own
// THREE and returns ordinary three.js objects; materials are always the page's.

import type * as ThreeNS from 'three'

export type DrawingThree = typeof ThreeNS
export type DrawingPoint = ThreeNS.Vector3 | [number, number, number] | { x: number; y: number; z: number }
type PerItem<T> = T | ((index: number) => T)

export interface DrawingBeadsOptions {
  /** Where each bead goes: points, or one flat list x, y, z, x, y, z, ... */
  at: ArrayLike<number> | DrawingPoint[]
  /** Radius, one for all or one per bead. */
  size?: PerItem<number>
  /** A colour per bead (multiplied with the material's own, so leave that white). */
  color?: (index: number) => ThreeNS.Color | string | number
  material: ThreeNS.Material
  /** A ball of radius 1 unless given. */
  geometry?: ThreeNS.BufferGeometry
}

export interface DrawingRodsOptions {
  /** The two ends of each rod. */
  between: [DrawingPoint, DrawingPoint][]
  size?: PerItem<number>
  color?: (index: number) => ThreeNS.Color | string | number
  material: ThreeNS.Material
  geometry?: ThreeNS.BufferGeometry
}

export interface DrawingTubeOptions {
  through: DrawingPoint[]
  /** One radius, or a function of how far along the tube (0 to 1). */
  size?: number | ((along: number) => number)
  material: ThreeNS.Material
  closed?: boolean
  segments?: number
  sides?: number
}

export function drawingPointBlock(THREE: DrawingThree, p: DrawingPoint): ThreeNS.Vector3 {
  return Array.isArray(p) ? new THREE.Vector3(p[0], p[1], p[2]) : new THREE.Vector3(p.x, p.y, p.z)
}

function needMaterial(what: string, material: unknown): void {
  if (!material) throw new Error(`kit.${what}: pass a material. The kit has no look of its own.`)
}

const isFlat = (at: DrawingBeadsOptions['at']): at is ArrayLike<number> => typeof (at as ArrayLike<unknown>)[0] === 'number'
const itemOf = <T>(value: PerItem<T>, i: number): T => (typeof value === 'function' ? (value as (index: number) => T)(i) : value)

function paint(THREE: DrawingThree, mesh: ThreeNS.InstancedMesh, count: number, color: DrawingBeadsOptions['color']): void {
  if (!color) return
  for (let i = 0; i < count; i++) {
    const c = color(i)
    mesh.setColorAt(i, (c as ThreeNS.Color).isColor ? (c as ThreeNS.Color) : new THREE.Color(c as string))
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
}

/** Move, resize or recolour beads made by `beads`. Only what is given changes; the count stays. */
export function setDrawingBeadsBlock(THREE: DrawingThree, mesh: ThreeNS.InstancedMesh, o: Partial<Pick<DrawingBeadsOptions, 'at' | 'size' | 'color'>>): void {
  const kept = mesh.userData.kitBeads as { at: DrawingBeadsOptions['at']; size: PerItem<number> }
  if (o.at) kept.at = o.at
  if (o.size !== undefined) kept.size = o.size
  if (o.at || o.size !== undefined) {
    const at = kept.at, flat = isFlat(at), n = Math.min(mesh.count, flat ? at.length / 3 : at.length)
    const m = new THREE.Matrix4()
    for (let i = 0; i < n; i++) {
      const s = itemOf(kept.size, i)
      m.makeScale(s, s, s)
      if (flat) m.setPosition(at[3 * i], at[3 * i + 1], at[3 * i + 2])
      else { const p = (at as DrawingPoint[])[i]; if (Array.isArray(p)) m.setPosition(p[0], p[1], p[2]); else m.setPosition(p.x, p.y, p.z) }
      mesh.setMatrixAt(i, m)
    }
    mesh.instanceMatrix.needsUpdate = true
  }
  paint(THREE, mesh, mesh.count, o.color)
}

/** Thousands of balls (or any one shape) in a single draw call. */
export function drawingBeadsBlock(THREE: DrawingThree, o: DrawingBeadsOptions): ThreeNS.InstancedMesh {
  needMaterial('beads', o.material)
  const count = isFlat(o.at) ? o.at.length / 3 : o.at.length
  const mesh = new THREE.InstancedMesh(o.geometry ?? new THREE.IcosahedronGeometry(1, count > 4000 ? 1 : count > 400 ? 2 : 3), o.material, count)
  // three.js would judge all of them by the first one's place, and hide the lot when that leaves the view
  mesh.frustumCulled = false
  mesh.userData.kitBeads = { at: o.at, size: o.size ?? 1 }
  setDrawingBeadsBlock(THREE, mesh, { at: o.at, color: o.color })
  return mesh
}

/** Many straight rods (bonds, wires, struts) in a single draw call. */
export function drawingRodsBlock(THREE: DrawingThree, o: DrawingRodsOptions): ThreeNS.InstancedMesh {
  needMaterial('rods', o.material)
  const mesh = new THREE.InstancedMesh(o.geometry ?? new THREE.CylinderGeometry(1, 1, 1, 12), o.material, o.between.length)
  mesh.frustumCulled = false
  const m = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion(), mid = new THREE.Vector3(), scale = new THREE.Vector3()
  o.between.forEach(([from, to], i) => {
    const a = drawingPointBlock(THREE, from), along = drawingPointBlock(THREE, to).sub(a), length = along.length(), r = itemOf(o.size ?? 0.1, i)
    mid.copy(a).addScaledVector(along, 0.5)
    if (length > 0) turn.setFromUnitVectors(up, along.multiplyScalar(1 / length)); else turn.set(0, 0, 0, 1)
    mesh.setMatrixAt(i, m.compose(mid, turn, scale.set(r, length, r)))
  })
  mesh.instanceMatrix.needsUpdate = true
  paint(THREE, mesh, o.between.length, o.color)
  return mesh
}

/** A smooth tube through points; its radius can change along the way. */
export function drawingTubeBlock(THREE: DrawingThree, o: DrawingTubeOptions): ThreeNS.Mesh {
  needMaterial('tube', o.material)
  const curve = new THREE.CatmullRomCurve3(o.through.map((p) => drawingPointBlock(THREE, p)), !!o.closed)
  const segments = o.segments ?? Math.max(16, o.through.length * 6), sides = o.sides ?? 12, size = o.size ?? 0.1
  const geometry = new THREE.TubeGeometry(curve, segments, typeof size === 'number' ? size : 1, sides, !!o.closed)
  if (typeof size === 'function') {
    const at = geometry.attributes.position as ThreeNS.BufferAttribute, c = new THREE.Vector3(), p = new THREE.Vector3()
    for (let i = 0; i <= segments; i++) {
      curve.getPointAt(i / segments, c)
      const r = size(i / segments)
      for (let j = 0; j <= sides; j++) { const k = i * (sides + 1) + j; p.fromBufferAttribute(at, k).sub(c).multiplyScalar(r).add(c); at.setXYZ(k, p.x, p.y, p.z) }
    }
    at.needsUpdate = true
  }
  return new THREE.Mesh(geometry, o.material)
}

/**
 * The box a thing fills, in its own space. Reads instances one by one, which
 * old three.js versions do not: their Box3.setFromObject sees only the first.
 */
export function drawingLocalBoxBlock(THREE: DrawingThree, object: ThreeNS.Object3D): ThreeNS.Box3 {
  const box = new THREE.Box3(), part = new THREE.Box3(), toLocal = new THREE.Matrix4(), m = new THREE.Matrix4(), inst = new THREE.Matrix4()
  object.updateWorldMatrix(true, true)
  toLocal.copy(object.matrixWorld).invert()
  object.traverse((o) => {
    const geometry = (o as ThreeNS.Mesh).geometry as ThreeNS.BufferGeometry | undefined
    if (!geometry?.attributes?.position) return
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    if (!geometry.boundingBox || geometry.boundingBox.isEmpty()) return
    m.multiplyMatrices(toLocal, o.matrixWorld)
    const mesh = o as ThreeNS.InstancedMesh
    if (mesh.isInstancedMesh) for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, inst); box.union(part.copy(geometry.boundingBox).applyMatrix4(inst.premultiply(m))) }
    else box.union(part.copy(geometry.boundingBox).applyMatrix4(m))
  })
  if (box.isEmpty()) box.set(new THREE.Vector3(), new THREE.Vector3())
  return box
}

/** The eight corners of a box, moved by a matrix when one is given. */
export function drawingCornersBlock(THREE: DrawingThree, box: ThreeNS.Box3, matrix?: ThreeNS.Matrix4): ThreeNS.Vector3[] {
  const out: ThreeNS.Vector3[] = []
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
    const p = new THREE.Vector3(x, y, z)
    out.push(matrix ? p.applyMatrix4(matrix) : p)
  }
  return out
}
