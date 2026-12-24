// The ground shadow of a model diagram: the drawing's solid parts, seen from above, each point slid away
// from the light by its height, blurred, and laid on the ground under everything. Made once per scene into
// a texture and shown as one plane, so it costs nothing per frame (docs/contracts/ENERGY.md).
import * as THREE from 'three'
import { HorizontalBlurShader } from 'three/examples/jsm/shaders/HorizontalBlurShader.js'
import { VerticalBlurShader } from 'three/examples/jsm/shaders/VerticalBlurShader.js'
import type { ModelDiagramSceneBlock } from './modelDiagramSceneBlock'
import { modelDiagramSurfacePointBlock } from './modelDiagramSurfaceBlock'

// How far a point's shadow falls on the ground per unit of its height (away from the
// light, which sits up and to the left), its softness in tile pitches, and the texture's longest side.
const SHADOW_SHEAR: [number, number] = [0.3, -0.45]
const SHADOW_SOFT = 1.6
const SHADOW_TEXELS = 1024

export interface ModelDiagramGroundBlock {
  /** The shadow of what `root` holds of this scene, in place of the last one. `page` is the page's colour. */
  build(scene: ModelDiagramSceneBlock, page: THREE.Color): void
  drop(): void
  dispose(): void
}

/** `root` holds the drawing's objects; `detail`, the focused step's lines, casts no shadow. Both are in `stage3`. */
export function createModelDiagramGroundBlock({ renderer, stage3, root, detail }: {
  renderer: THREE.WebGLRenderer
  stage3: THREE.Scene
  root: THREE.Group
  detail: THREE.Group
}): ModelDiagramGroundBlock {
  let ground: { mesh: THREE.Mesh; target: THREE.WebGLRenderTarget } | null = null
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide, toneMapped: false })
  const drop = () => {
    if (!ground) return
    stage3.remove(ground.mesh); ground.mesh.geometry.dispose(); (ground.mesh.material as THREE.Material).dispose(); ground.target.dispose()
    ground = null
  }
  const build = (s: ModelDiagramSceneBlock, page: THREE.Color) => {
    drop()
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity
    const add = (x: number, y: number, z: number, r = 0) => {
      x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); z0 = Math.min(z0, z - r); z1 = Math.max(z1, z + r)
    }
    for (const g of s.grids) { add(g.cx - g.w / 2, g.cy - g.h / 2, 0); add(g.cx + g.w / 2, g.cy + g.h / 2, Math.max(0, ...g.heights)) }
    for (const x of s.slabs) { add(x.c[0] - x.w / 2, x.c[1] - x.h / 2, x.c[2] - x.d / 2); add(x.c[0] + x.w / 2, x.c[1] + x.h / 2, x.c[2] + x.d / 2) }
    for (const r of s.rods) { add(r.a[0], r.a[1], r.a[2], r.r); add(r.b[0], r.b[1], r.b[2], r.r) }
    for (const d of s.dots) add(d.p[0], d.p[1], d.p[2], d.r)
    for (const f of s.surfaces ?? []) for (const h of [Math.min(0, ...f.heights), Math.max(0, ...f.heights)]) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const p = modelDiagramSurfacePointBlock(f, a, b, h); add(p[0], p[1], p[2]) }
    if (!Number.isFinite(x0)) return
    const zG = z0 - 0.02, tall = z1 - zG
    const [sx, sy] = SHADOW_SHEAR
    const pitches = s.grids.map((g) => g.p).sort((a, b) => a - b)
    const soft = (pitches.length ? pitches[pitches.length >> 1] : 0.3) * SHADOW_SOFT, pad = soft * 2.5
    const gx0 = x0 + Math.min(0, sx * tall) - pad, gx1 = x1 + Math.max(0, sx * tall) + pad
    const gy0 = y0 + Math.min(0, sy * tall) - pad, gy1 = y1 + Math.max(0, sy * tall) + pad
    const gw = gx1 - gx0, gh = gy1 - gy0, gcx = (gx0 + gx1) / 2, gcy = (gy0 + gy1) / 2
    const k = SHADOW_TEXELS / Math.max(gw, gh)
    const tw = Math.max(16, Math.round(gw * k)), th = Math.max(16, Math.round(gh * k))
    const opts = { depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }
    const target = new THREE.WebGLRenderTarget(tw, th, opts), spare = new THREE.WebGLRenderTarget(tw, th, opts)

    // a camera straight above, sheared so a point at height z lands (sx, sy) * z away on the ground
    const camZ = zG + tall + 1
    const cam = new THREE.OrthographicCamera(-gw / 2, gw / 2, gh / 2, -gh / 2, 0, tall + 2)
    cam.position.set(gcx, gcy, camZ); cam.updateMatrixWorld()
    const lift = camZ - zG
    cam.projectionMatrix.multiply(new THREE.Matrix4().set(1, 0, sx, sx * lift, 0, 1, sy, sy * lift, 0, 0, 1, 0, 0, 0, 0, 1))
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()

    const was = { target: renderer.getRenderTarget(), clear: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), bg: stage3.background }
    const hidden = root.children.filter((o) => (o as THREE.LineSegments).isLineSegments || (o as THREE.Sprite).isSprite)
    for (const o of hidden) o.visible = false
    detail.visible = false
    stage3.background = null; stage3.overrideMaterial = shadowMat
    renderer.setClearColor(0x000000, 0)
    renderer.setRenderTarget(target); renderer.render(stage3, cam)
    stage3.overrideMaterial = null; stage3.background = was.bg
    for (const o of hidden) o.visible = true
    detail.visible = true

    // blur: twice across and down, the second pass finer
    const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    const blurH = new THREE.ShaderMaterial({ ...HorizontalBlurShader, uniforms: THREE.UniformsUtils.clone(HorizontalBlurShader.uniforms), depthTest: false, depthWrite: false })
    const blurV = new THREE.ShaderMaterial({ ...VerticalBlurShader, uniforms: THREE.UniformsUtils.clone(VerticalBlurShader.uniforms), depthTest: false, depthWrite: false })
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blurH)
    const quadScene = new THREE.Scene(); quadScene.add(quad)
    for (const share of [1, 0.45]) {
      quad.material = blurH; blurH.uniforms.tDiffuse.value = target.texture; blurH.uniforms.h.value = (soft * share) / 4 / gw
      renderer.setRenderTarget(spare); renderer.render(quadScene, quadCam)
      quad.material = blurV; blurV.uniforms.tDiffuse.value = spare.texture; blurV.uniforms.v.value = (soft * share) / 4 / gh
      renderer.setRenderTarget(target); renderer.render(quadScene, quadCam)
    }
    quad.geometry.dispose(); blurH.dispose(); blurV.dispose(); spare.dispose()
    renderer.setRenderTarget(was.target); renderer.setClearColor(was.clear, was.alpha)

    // darker on a light page, lighter on a dark one, where a black shadow would sink into the page
    const lum = 0.2126 * page.r + 0.7152 * page.g + 0.0722 * page.b
    const mat = new THREE.MeshBasicMaterial({ color: 0x000000, map: target.texture, transparent: true, opacity: 0.1 + 0.16 * lum, depthWrite: false, toneMapped: false })
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(gw, gh), mat)
    mesh.position.set(gcx, gcy, zG); mesh.renderOrder = -2; mesh.frustumCulled = false
    stage3.add(mesh)
    ground = { mesh, target }
  }
  return { build, drop, dispose() { drop(); shadowMat.dispose() } }
}
