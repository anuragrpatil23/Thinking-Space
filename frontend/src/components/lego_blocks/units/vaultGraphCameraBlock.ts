// The vault graph's camera: how a hand moves it, and what it frames.

import { fitGraphToIdsBlock } from '@/components/lego_blocks/units/vaultGraphFitBlock'
import type { VaultGraphNode } from '@/services/orchestrators/vaultGraphOrch'

/** What the camera needs of the drawing library. */
export interface VaultGraphCameraTargetBlock {
  graphData(): { nodes: VaultGraphNode[] }
  screen2GraphCoords(x: number, y: number): { x: number; y: number }
  centerAt(): { x: number; y: number }
  centerAt(x: number, y: number, ms?: number): unknown
  zoom(): number
  zoom(k: number, ms?: number): unknown
  zoomToFit(ms?: number, padding?: number): unknown
}

/**
 * Two-finger trackpad scroll pans, pinch / ⌘+wheel zooms around the cursor, as on the app's other
 * canvases (useInfiniteCanvasBlock); the library's own drag and wheel are off. Returns the way to stop listening.
 */
export function listenToGraphWheelBlock(graph: VaultGraphCameraTargetBlock, container: HTMLElement): () => void {
  const onWheel = (e: WheelEvent) => {
    e.preventDefault()
    const rect = container.getBoundingClientRect()
    const cx = e.clientX - rect.left
    const cy = e.clientY - rect.top
    if (e.ctrlKey || e.metaKey) {
      // Pinch / ⌘-scroll → zoom, holding the point under the cursor fixed.
      const before = graph.screen2GraphCoords(cx, cy)
      const factor = Math.exp(-e.deltaY * 0.01)
      graph.zoom(Math.max(0.05, Math.min(12, graph.zoom() * factor)), 0)
      const after = graph.screen2GraphCoords(cx, cy)
      const c = graph.centerAt()
      graph.centerAt(c.x + (before.x - after.x), c.y + (before.y - after.y), 0)
    } else {
      // Two-finger scroll → pan. Screen delta → graph delta is /zoom.
      const k = graph.zoom() || 1
      const c = graph.centerAt()
      graph.centerAt(c.x + e.deltaX / k, c.y + e.deltaY / k, 0)
    }
  }
  container.addEventListener('wheel', onWheel, { passive: false })
  return () => container.removeEventListener('wheel', onWheel)
}

/** Frame the notes asked for, or all of them. */
export function frameGraphBlock(graph: VaultGraphCameraTargetBlock, container: HTMLElement, ids: ReadonlySet<string> | undefined, ms: number): void {
  const { nodes } = graph.graphData()
  if (ids && ids.size > 0) fitGraphToIdsBlock(graph, container, ids, ms)
  // A person's first notes: capped, or one dot fills the page.
  else if (nodes.length < 10) fitGraphToIdsBlock(graph, container, new Set(nodes.map(node => String(node.id))), ms)
  else graph.zoomToFit(ms, 48)
}
