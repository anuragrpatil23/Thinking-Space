// The shapes and materials of a model diagram, made once and reused by every scene, and the circles with a sign in them.
import type * as ThreeNS from 'three'
import type { ModelDiagramThreeBlock } from './modelDiagramObjectsBlock'

export type ModelDiagramStuffBlock = ReturnType<typeof createModelDiagramStuffBlock>

export function createModelDiagramStuffBlock(THREE: ModelDiagramThreeBlock, css: Record<string, string>) {
  const boxGeo = new THREE.BoxGeometry(1, 1, 1)
  const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 8)
  const ballGeo = new THREE.SphereGeometry(1, 14, 10)
  const tileMat = new THREE.MeshLambertMaterial({ color: 0xffffff })
  const slabMat = new THREE.MeshLambertMaterial({ color: 0xffffff })
  const slabGlass = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 })
  const lineMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, toneMapped: false })
  const rodMats = new Map<number, ThreeNS.MeshBasicMaterial>()
  const rodMat = (opacity: number) => {
    let m = rodMats.get(opacity)
    if (!m) { m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: opacity < 1, opacity, toneMapped: false }); rodMats.set(opacity, m) }
    return m
  }
  // A surface's sheet: it carries its own light in its colours (so it looks the same from both sides and in
  // both themes), is a little see-through, and is pushed back a hair so its mesh lines win.
  const surfaceMats = new Map<number, ThreeNS.MeshBasicMaterial>()
  const surfaceMat = (opacity: number) => {
    let m = surfaceMats.get(opacity)
    if (!m) {
      m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: opacity < 1, opacity, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4, toneMapped: false })
      surfaceMats.set(opacity, m)
    }
    return m
  }

  // a canvas texture holds sRGB colours: said one way before three.js r152 and another after
  const srgbTexture = (tex: ThreeNS.Texture) => {
    const t = tex as ThreeNS.Texture & { colorSpace?: string; encoding?: number }
    if ('colorSpace' in t && (THREE as unknown as { SRGBColorSpace?: string }).SRGBColorSpace) t.colorSpace = (THREE as unknown as { SRGBColorSpace: string }).SRGBColorSpace
    else t.encoding = (THREE as unknown as { sRGBEncoding: number }).sRGBEncoding
  }
  const circleTex = new Map<string, ThreeNS.CanvasTexture>()
  const spriteMats = new Map<string, ThreeNS.SpriteMaterial>()

  const texCircle = (text: string) => {
    const key = `${css.bg}|${css.neuron}|${text}`
    let tex = circleTex.get(key)
    if (tex) return tex
    const cv = document.createElement('canvas'); cv.width = cv.height = 256
    const g = cv.getContext('2d')!
    g.fillStyle = css.bg; g.beginPath(); g.arc(128, 128, 112, 0, 6.2832); g.fill(); g.lineWidth = 12; g.strokeStyle = css.neuron; g.stroke()
    g.fillStyle = css.neuron; g.textAlign = 'center'; g.textBaseline = 'middle'
    const ps = text.split('|'), font = '"IBM Plex Sans",system-ui,sans-serif'
    if (ps.length === 3) {
      g.font = `600 74px ${font}`; g.fillText(ps[0], 128, 84); g.font = `500 40px ${font}`; g.fillText(ps[1], 128, 133); g.font = `500 46px ${font}`; g.fillText(ps[2], 128, 180)
    } else { g.font = `600 ${text.length > 3 ? 52 : 92}px ${font}`; g.fillText(text, 128, 132) }
    tex = new THREE.CanvasTexture(cv); srgbTexture(tex); circleTex.set(key, tex)
    return tex
  }
  const spriteMat = (text: string) => {
    const key = `${css.bg}|${css.neuron}|${text}`
    let m = spriteMats.get(key)
    if (!m) { m = new THREE.SpriteMaterial({ map: texCircle(text), transparent: true, toneMapped: false }); spriteMats.set(key, m) }
    return m
  }
  const dropCircles = () => {
    for (const m of spriteMats.values()) m.dispose(); spriteMats.clear()
    for (const t of circleTex.values()) t.dispose(); circleTex.clear()
  }

  /** Empties a group, and frees what was made for it alone. */
  const wipe = (g: ThreeNS.Group) => {
    while (g.children.length) {
      const o = g.children.pop() as ThreeNS.Object3D & { geometry?: ThreeNS.BufferGeometry; dispose?: () => void }
      if (o.geometry && o.geometry !== boxGeo && o.geometry !== cylGeo && o.geometry !== ballGeo) o.geometry.dispose()
      if ((o as ThreeNS.InstancedMesh).isInstancedMesh) o.dispose?.()
      if (o.userData.ownMaterial) ((o as unknown as ThreeNS.Mesh).material as ThreeNS.Material).dispose()
    }
  }

  const dispose = () => {
    dropCircles()
    for (const g of [boxGeo, cylGeo, ballGeo]) g.dispose()
    for (const m of [tileMat, slabMat, slabGlass, lineMat, ...rodMats.values(), ...surfaceMats.values()]) m.dispose()
  }

  return { boxGeo, cylGeo, ballGeo, tileMat, slabMat, slabGlass, lineMat, rodMat, surfaceMat, spriteMat, dropCircles, wipe, dispose }
}
