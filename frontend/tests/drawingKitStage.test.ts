// The page's own things over the stage (kit.drawing's avoid): which bands they take, and a camera fit that uses the rest.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createDrawingFlightBlock, drawingFreeInsetsBlock, type DrawingStageBlock } from '@/services/lego_blocks/units/drawingKitCameraBlock'

describe('the bands walls take', () => {
  it('a header takes the top, a side panel its side, and a wall off the stage nothing', () => {
    expect(drawingFreeInsetsBlock(1000, 800, [{ left: 0, top: 0, right: 1000, bottom: 60 }])).toEqual({ top: 60, right: 0, foot: 0, left: 0 })
    expect(drawingFreeInsetsBlock(1000, 800, [{ left: 700, top: 80, right: 1000, bottom: 700 }])).toEqual({ top: 0, right: 300, foot: 0, left: 0 })
    expect(drawingFreeInsetsBlock(1000, 800, [{ left: 1100, top: 0, right: 1300, bottom: 50 }])).toEqual({ top: 0, right: 0, foot: 0, left: 0 })
    expect(drawingFreeInsetsBlock(1000, 800, [{ left: 0, top: 750, right: 400, bottom: 800 }], 120)).toEqual({ top: 0, right: 0, foot: 120, left: 0 })
  })
})

const fitted = (stage: DrawingStageBlock) => {
  const camera = new THREE.PerspectiveCamera(35, stage.w / stage.h, 0.1, 1000)
  camera.position.set(0, 0, 10)
  const flight = createDrawingFlightBlock({ THREE, camera, stage: () => stage })
  const thing = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1))
  flight.to(thing, { from: [0, 0, 1], fill: 0.8, quick: true })
  camera.updateMatrixWorld(true)
  const px = (p: THREE.Vector3) => { const v = p.clone().project(camera); return { x: (v.x + 1) / 2 * stage.w, y: (1 - v.y) / 2 * stage.h } }
  const corners = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => px(new THREE.Vector3(x, y, z)))))
  return { position: camera.position.toArray(), centre: px(new THREE.Vector3()), left: Math.min(...corners.map((c) => c.x)), right: Math.max(...corners.map((c) => c.x)), top: Math.min(...corners.map((c) => c.y)), bottom: Math.max(...corners.map((c) => c.y)) }
}

describe('a camera fit with walls', () => {
  it('a page that names no walls is fitted exactly as before', () => {
    expect(fitted({ w: 1000, h: 800, foot: 100 }).position).toEqual(fitted({ w: 1000, h: 800, foot: 100, top: 0, left: 0, right: 0 }).position)
  })
  it('puts the thing in the middle of the free part, inside it', () => {
    const f = fitted({ w: 1000, h: 800, left: 300, top: 80 })
    expect(f.centre.x).toBeCloseTo(650, 0)
    expect(f.centre.y).toBeCloseTo(440, 0)
    expect(f.left).toBeGreaterThan(300)
    expect(f.top).toBeGreaterThan(80)
    expect(f.right).toBeLessThan(1000)
  })
})
