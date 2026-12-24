import type * as ThreeNS from 'three'
import type { DrawingThree } from './drawingKitShapesBlock'

type Press = (hit: ThreeNS.Intersection) => void

/** A tap on a thing in the drawing, told apart from a drag. Returns what makes a thing answer one. */
export function drawingTapsBlock({ THREE, canvas, camera, draw }: { THREE: DrawingThree; canvas: HTMLCanvasElement; camera: () => ThreeNS.Camera; draw: () => void }) {
  const tappable: { at: ThreeNS.Object3D; press: Press }[] = []
  let down: [number, number] | null = null
  canvas.addEventListener('pointerdown', (e) => { down = e.isPrimary ? [e.clientX, e.clientY] : null })
  canvas.addEventListener('pointerup', (e) => {
    if (!down || !tappable.length || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return
    const b = canvas.getBoundingClientRect(), ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), camera() as ThreeNS.PerspectiveCamera)
    let best: { hit: ThreeNS.Intersection; press: Press } | null = null
    for (const t of tappable) { const hit = ray.intersectObject(t.at, true)[0]; if (hit && (!best || hit.distance < best.hit.distance)) best = { hit, press: t.press } }
    if (best) { best.press(best.hit); draw() }
  })
  return (at: ThreeNS.Object3D, press: Press) => { tappable.push({ at, press }) }
}
