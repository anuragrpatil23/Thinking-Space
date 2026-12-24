import type { VaultGraphNode } from '@/services/orchestrators/vaultGraphOrch'

// Upper bound on the camera zoom when framing a node subset. force-graph's
// zoomToFit maxes out the zoom for a zero-size bounding box (a lone node or a
// tight pair), so it would fill the whole canvas with one dot — this caps it.
const GRAPH_FIT_MAX_ZOOM = 2.2

interface GraphFitTarget {
  graphData: () => { nodes: VaultGraphNode[] }
  centerAt: (x: number, y: number, ms?: number) => void
  zoom: (k: number, ms?: number) => void
}

/** Center + zoom the camera onto a set of node ids, clamped so a small
 *  selection frames tightly without over-zooming. */
export function fitGraphToIdsBlock(
  graph: GraphFitTarget,
  containerEl: HTMLElement,
  ids: ReadonlySet<string>,
  ms: number,
  padding = 80,
): void {
  const matched = (graph.graphData().nodes as VaultGraphNode[]).filter(
    n => ids.has(n.id) && Number.isFinite(n.x) && Number.isFinite(n.y),
  )
  if (matched.length === 0) return
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (const n of matched) {
    const x = n.x as number
    const y = n.y as number
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }
  const cx = (minX + maxX) / 2
  const cy = (minY + maxY) / 2
  const spanX = maxX - minX
  const spanY = maxY - minY
  const availW = Math.max(1, containerEl.clientWidth - padding * 2)
  const availH = Math.max(1, containerEl.clientHeight - padding * 2)
  const k = (spanX < 1 && spanY < 1)
    ? GRAPH_FIT_MAX_ZOOM
    : Math.min(GRAPH_FIT_MAX_ZOOM, availW / Math.max(spanX, 1), availH / Math.max(spanY, 1))
  graph.centerAt(cx, cy, ms)
  graph.zoom(k, ms)
}
