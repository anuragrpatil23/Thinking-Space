// Part of the drawing kit (drawingKitBlock.ts): moving the page's own camera to
// something worth looking at. Works with any controls that have a `target`
// (OrbitControls and its kin), or with none.

import type * as ThreeNS from 'three'
import { drawingCornersBlock, drawingLocalBoxBlock, drawingPointBlock, type DrawingPoint, type DrawingThree } from './drawingKitShapesBlock'

export interface DrawingView { position: DrawingPoint; target: DrawingPoint }
/** An object, a list of objects, a box, a point, or an exact place to stand. */
export type DrawingLook = ThreeNS.Object3D | (ThreeNS.Object3D | DrawingPoint)[] | ThreeNS.Box3 | DrawingPoint | DrawingView

export interface DrawingLookOptions {
  /** Which side to look from, as a direction out of the thing. The side the camera is on now unless given. */
  from?: DrawingPoint
  /** How much of the stage the thing takes, 0 to 1. Default 0.8. */
  fill?: number
  /** How far to stand, when the thing is a point. The distance now unless given. */
  distance?: number
  seconds?: number
  /** Arrive at once. */
  quick?: boolean
}

export interface DrawingControls { target: ThreeNS.Vector3; update?: (delta?: number) => unknown; enabled?: boolean; addEventListener?: unknown }
type AnyCamera = ThreeNS.PerspectiveCamera | ThreeNS.OrthographicCamera

export interface DrawingFlightSetup {
  THREE: DrawingThree
  camera: ThreeNS.Camera
  controls?: DrawingControls | null
  /** The stage in pixels, and how much of each edge is covered (the kit's bar at the foot, the page's own walls). */
  stage: () => DrawingStageBlock
}

/** A stage in pixels, with the bands along its edges that something covers. */
export interface DrawingStageBlock { w: number; h: number; foot?: number; top?: number; left?: number; right?: number }

/**
 * The bands of a w × h stage that walls laid over it cover. Each wall (a box
 * in stage pixels) takes the band along the edge that costs the least of the
 * stage: a header takes the top, a side panel its side. A wall that covers
 * nothing of the stage takes nothing. `foot` is what is covered already.
 */
export function drawingFreeInsetsBlock(w: number, h: number, walls: { left: number; top: number; right: number; bottom: number }[], foot = 0): { top: number; right: number; foot: number; left: number } {
  const out = { top: 0, right: 0, foot, left: 0 }
  for (const b of walls) {
    const l = Math.max(0, b.left), t = Math.max(0, b.top), r = Math.min(w, b.right), btm = Math.min(h, b.bottom)
    if (r <= l || btm <= t) continue
    const bands: [keyof typeof out, number, number][] = [['top', btm, btm * w], ['foot', h - t, (h - t) * w], ['left', r, r * h], ['right', w - l, (w - l) * h]]
    const [side, size] = bands.sort((a, b2) => a[2] - b2[2])[0]
    out[side] = Math.max(out[side], size)
  }
  return out
}

export interface DrawingFlight {
  to: (look: DrawingLook, o?: DrawingLookOptions) => void
  /** Move one frame on. True while there is further to go. */
  tick: (dt: number) => boolean
  stop: () => void
  readonly busy: boolean
  setCamera: (camera: ThreeNS.Camera, controls?: DrawingControls | null) => void
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

const isView = (x: DrawingLook): x is DrawingView => !!(x as DrawingView).position && !!(x as DrawingView).target && !(x as ThreeNS.Object3D).isObject3D

export function createDrawingFlightBlock(setup: DrawingFlightSetup): DrawingFlight {
  const { THREE } = setup
  let camera = setup.camera as AnyCamera, controls = setup.controls ?? null
  const ownTarget = new THREE.Vector3()
  // with no controls, the point looked at is in front of the camera, as far off as the origin is
  const aim = () => { const d = new THREE.Vector3(); camera.getWorldDirection(d); return ownTarget.copy(camera.position).addScaledVector(d, Math.max(0.001, camera.position.length())) }
  let target = controls?.target ?? aim()
  let flight: { p0: ThreeNS.Vector3; t0: ThreeNS.Vector3; axis: ThreeNS.Vector3; angle: number; d0: number; p1: ThreeNS.Vector3; t1: ThreeNS.Vector3; d1: number; z0: number; z1: number; k: number; seconds: number } | null = null

  const apply = () => {
    camera.lookAt(target)
    controls?.update?.()
  }

  const place = (look: DrawingLook, o: DrawingLookOptions): { p: ThreeNS.Vector3; t: ThreeNS.Vector3; zoom: number } => {
    if (isView(look)) return { p: drawingPointBlock(THREE, look.position), t: drawingPointBlock(THREE, look.target), zoom: camera.zoom }
    const dir = o.from ? drawingPointBlock(THREE, o.from) : camera.position.clone().sub(target)
    if (dir.lengthSq() < 1e-12) dir.set(0, 0, 1)
    const now = camera.position.distanceTo(target)
    dir.normalize()
    let corners: ThreeNS.Vector3[]
    // a list may mix things and points ([x, y, z] or a Vector3)
    if (Array.isArray(look) && typeof look[0] !== 'number') corners = (look as (ThreeNS.Object3D | DrawingPoint)[]).flatMap((x) => (x as ThreeNS.Object3D).isObject3D
      ? drawingCornersBlock(THREE, drawingLocalBoxBlock(THREE, x as ThreeNS.Object3D), (x as ThreeNS.Object3D).matrixWorld)
      : [drawingPointBlock(THREE, x as DrawingPoint)])
    else if ((look as ThreeNS.Object3D).isObject3D) { const x = look as ThreeNS.Object3D; corners = drawingCornersBlock(THREE, drawingLocalBoxBlock(THREE, x), x.matrixWorld) }
    else if ((look as ThreeNS.Box3).isBox3) corners = drawingCornersBlock(THREE, look as ThreeNS.Box3)
    else {
      const t = drawingPointBlock(THREE, look as DrawingPoint)
      return { p: t.clone().addScaledVector(dir, o.distance ?? now), t, zoom: camera.zoom }
    }
    const box = new THREE.Box3().setFromPoints(corners), t = box.getCenter(new THREE.Vector3())
    const { w, h, foot = 0, top = 0, left = 0, right: rightBand = 0 } = setup.stage(), fill = o.fill ?? 0.8
    const open = Math.max(0.3, 1 - (foot + top) / Math.max(1, h)), openW = Math.max(0.3, 1 - (left + rightBand) / Math.max(1, w))
    // the camera's own right and up once it stands on that side
    const right = new THREE.Vector3().crossVectors(camera.up, dir)
    if (right.lengthSq() < 1e-8) right.set(1, 0, 0)
    right.normalize()
    const up = new THREE.Vector3().crossVectors(dir, right), v = new THREE.Vector3()
    let d = 0, halfW = 0, halfH = 0, zoom = camera.zoom, tall: number, wide: number
    const persp = (camera as ThreeNS.PerspectiveCamera).isPerspectiveCamera ? (camera as ThreeNS.PerspectiveCamera) : null
    const tan = persp ? Math.tan((persp.fov * Math.PI) / 360) / persp.zoom : 0, aspect = w / Math.max(1, h)
    for (const c of corners) {
      v.copy(c).sub(t)
      const x = Math.abs(v.dot(right)), y = Math.abs(v.dot(up)), z = v.dot(dir)
      halfW = Math.max(halfW, x); halfH = Math.max(halfH, y)
      if (persp) d = Math.max(d, z + y / (tan * fill * open), z + x / (tan * aspect * fill * openW))
    }
    if (persp) {
      if (d <= 0) d = o.distance ?? now
      tall = 2 * d * tan; wide = tall * aspect
    } else {
      const ortho = camera as ThreeNS.OrthographicCamera
      if (halfW || halfH) zoom = Math.min(((ortho.right - ortho.left) / 2) * fill * openW / Math.max(halfW, 1e-9), ((ortho.top - ortho.bottom) / 2) * fill * open / Math.max(halfH, 1e-9))
      d = Math.max(now, halfW, halfH)
      tall = (ortho.top - ortho.bottom) / zoom; wide = (ortho.right - ortho.left) / zoom
    }
    // move the thing into the part of the stage nothing covers (the foot's bar, the page's walls)
    t.addScaledVector(up, (-tall * ((foot - top) / Math.max(1, h))) / 2)
    if (left || rightBand) t.addScaledVector(right, (-wide * ((left - rightBand) / Math.max(1, w))) / 2)
    return { p: t.clone().addScaledVector(dir, d), t, zoom }
  }

  const arrive = (p: ThreeNS.Vector3, t: ThreeNS.Vector3, zoom: number) => {
    camera.position.copy(p); target.copy(t)
    if (camera.zoom !== zoom) { camera.zoom = zoom; camera.updateProjectionMatrix() }
    apply()
  }

  return {
    to(look, o = {}) {
      const end = place(look, o), seconds = o.seconds ?? 1.2
      if (o.quick || seconds <= 0) { flight = null; arrive(end.p, end.t, end.zoom); return }
      const a = camera.position.clone().sub(target), b = end.p.clone().sub(end.t), d0 = Math.max(1e-6, a.length()), d1 = Math.max(1e-6, b.length())
      a.divideScalar(d0); b.divideScalar(d1)
      const axis = new THREE.Vector3().crossVectors(a, b), angle = Math.acos(Math.max(-1, Math.min(1, a.dot(b))))
      // straight behind: swing round the upright, not through the middle of the thing
      if (axis.lengthSq() < 1e-10) axis.copy(camera.up); else axis.normalize()
      flight = { p0: a, t0: target.clone(), axis, angle, d0, p1: end.p, t1: end.t, d1, z0: camera.zoom, z1: end.zoom, k: 0, seconds }
    },
    tick(dt) {
      if (!flight) return false
      const f = flight
      f.k = Math.min(1, f.k + dt / f.seconds)
      if (f.k >= 1) { flight = null; arrive(f.p1, f.t1, f.z1); return false }
      const e = ease(f.k)
      target.lerpVectors(f.t0, f.t1, e)
      // distance changes by equal ratios, so a fall from far to near is even all the way
      camera.position.copy(f.p0).applyAxisAngle(f.axis, f.angle * e).multiplyScalar(f.d0 * Math.pow(f.d1 / f.d0, e)).add(target)
      if (f.z0 !== f.z1) { camera.zoom = f.z0 * Math.pow(f.z1 / f.z0, e); camera.updateProjectionMatrix() }
      apply()
      return true
    },
    stop() { flight = null },
    get busy() { return !!flight },
    setCamera(next, nextControls) { flight = null; camera = next as AnyCamera; controls = nextControls ?? null; target = controls?.target ?? aim() },
  }
}
