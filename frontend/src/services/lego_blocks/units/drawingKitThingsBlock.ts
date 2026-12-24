// The words that go with a drawing, as data (drawingDetailsBlock): of its things, and of the whole.
// Laid out by the app, or by the kit's own panel.
import type * as ThreeNS from 'three'
import type { DrawingHandshake } from './drawingKitBlock'
import { createDrawingDetailsPanelBlock } from './drawingKitDetailsBlock'
import type { DrawingThree } from './drawingKitShapesBlock'

export const drawingSlugBlock = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')

export function createDrawingThingsBlock({ THREE, scene, dark, draw, onTap, onRoom }: {
  THREE: DrawingThree
  scene: ThreeNS.Scene
  dark: () => boolean
  draw: () => void
  onTap: (at: ThreeNS.Object3D, press: () => void) => void
  /** The panel took or gave back room. */
  onRoom: () => void
}) {
  const things = new Map<string, { title: string; text: string; at: ThreeNS.Object3D }>(), sections: { title: string; text: string }[] = []
  let shown = '', hosted = false, panel: ReturnType<typeof createDrawingDetailsPanelBlock> | null = null, mark: ThreeNS.Object3D | null = null, markTimer = 0
  const handshake = (): DrawingHandshake => (window as unknown as { drawing?: DrawingHandshake }).drawing ?? {}
  const panelOf = () => { if (!panel) { panel = createDrawingDetailsPanelBlock(handshake(), { onRoom }); if (hosted) panel.host(true) } return panel }
  const show = (id: string) => {
    const t = things.get(id)
    if (!t) return
    // a box round the thing for a moment, in the page's own three.js
    if (mark) scene.remove(mark)
    const helper = new (THREE as unknown as { BoxHelper: new (o: ThreeNS.Object3D, c: number) => ThreeNS.Object3D }).BoxHelper(t.at, dark() ? 0xffd24a : 0xd9480f)
    scene.add(helper); mark = helper; draw()
    clearTimeout(markTimer); markTimer = window.setTimeout(() => { if (mark === helper) { scene.remove(helper); mark = null; draw() } }, 1800)
  }
  const detail = (at: ThreeNS.Object3D, words: { title: string; text: string; id?: string }): string => {
    const id = words.id ?? (drawingSlugBlock(words.title).replace(/[^\w.-]/g, '').slice(0, 64) || `thing-${things.size + 1}`)
    things.set(id, { title: words.title, text: words.text, at })
    onTap(at, () => { shown = id; show(id); dispatchEvent(new CustomEvent('drawing-detail', { detail: { id } })) })
    panelOf()
    return id
  }

  return {
    panelOf, show, detail,
    details: (list: { title: string; text: string }[]) => { sections.push(...list); panelOf().refresh() },
    /** The panel, while it takes room. */
    walls: (): Element[] => (panel?.open ? [panel.el] : []),
    /** What the drawing offers whoever shows it, of its words. */
    offered: {
      get details() { return things.size || sections.length ? { things: [...things].map(([id, t]) => ({ id, title: t.title, text: t.text })), sections } : undefined },
      get shown() { return shown },
      show,
      hostDetails: (yes: boolean) => { hosted = !!yes; panel?.host(hosted) },
    },
  }
}
