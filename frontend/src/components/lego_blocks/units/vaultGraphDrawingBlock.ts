// The vault graph in its box: the force-graph library with this app's paint, focus, camera and places
// put on it, resting while nothing happens. It lives from one set of data to the next.

import type ForceGraphClass from 'force-graph'
import { frameGraphBlock, listenToGraphWheelBlock } from '@/components/lego_blocks/units/vaultGraphCameraBlock'
import { fitGraphToIdsBlock } from '@/components/lego_blocks/units/vaultGraphFitBlock'
import { vaultGraphFocusBlock } from '@/components/lego_blocks/units/vaultGraphFocusBlock'
import { drawGlowsBlock } from '@/components/lego_blocks/units/vaultGraphGlowBlock'
import { drawLabelsBlock } from '@/components/lego_blocks/units/vaultGraphLabelsBlock'
import { linkColourBlock, linkWidthBlock, paintNodeAreaBlock, paintNodeBlock } from '@/components/lego_blocks/units/vaultGraphPaintBlock'
import { settleGraphBlock, takeGraphPlacesBlock, type VaultGraphPlacesBlock } from '@/components/lego_blocks/units/vaultGraphPlacesBlock'
import { buildClusterRegionDefs, type ClusterRegionFrame } from '@/components/lego_blocks/units/vaultGraphRegionsBlock'
import { bothEndsBlock, graphNeighboursBlock, nodeShownBlock, type GraphLinkBlock, type VaultGraphViewBlock } from '@/components/lego_blocks/units/vaultGraphViewBlock'
import { restingGraphBlock } from '@/components/lego_blocks/units/restingGraphBlock'
import type { layoutVaultGraphBlock } from '@/services/lego_blocks/integrations/vaultGraphLayoutBlock'
import type { VaultGraphData, VaultGraphNode } from '@/services/orchestrators/vaultGraphOrch'

export interface VaultGraphDrawingOptionsBlock {
  data: VaultGraphData
  view: VaultGraphViewBlock
  places: VaultGraphPlacesBlock
  /** Somebody can see it: otherwise nothing is laid out or drawn (ENERGY.md) */
  shown(): boolean
  /** The notes the camera was asked to frame, if any: they win over framing everything */
  wanted(): ReadonlySet<string> | undefined
  onHover(node: VaultGraphNode | null): void
  onSelect(node: VaultGraphNode | null): void
  /** A click with ⌘ or ⌥, which leaves the graph */
  onLeave(node: VaultGraphNode, event: MouseEvent): void
  onBackground(): void
}

export type VaultGraphDrawingBlock = ReturnType<typeof vaultGraphDrawingBlock>

/** The library and the layout are handed in: both are loaded with the graph, never with the app. */
export function vaultGraphDrawingBlock(
  { ForceGraph, layout }: { ForceGraph: typeof ForceGraphClass; layout: typeof layoutVaultGraphBlock },
  container: HTMLElement,
  { data, view, places, shown, wanted, onHover, onSelect, onLeave, onBackground }: VaultGraphDrawingOptionsBlock,
) {
  let rest: ReturnType<typeof restingGraphBlock> | null = null
  let settling: ReturnType<typeof settleGraphBlock> | null = null
  let hasEnded = false
  let regionFrames: ClusterRegionFrame[] = []
  const regions = buildClusterRegionDefs(data.nodes)
  const neighbours = graphNeighboursBlock(data.links as GraphLinkBlock[])
  const isShown = (node: VaultGraphNode) => nodeShownBlock(view, node)

  function redraw() {
    // Re-setting an accessor marks the scene dirty without touching data.
    graph.nodeVisibility(graph.nodeVisibility())
    rest?.wake()
  }
  const focus = vaultGraphFocusBlock({
    view,
    neighboursOf: id => neighbours.get(id) ?? new Set(),
    redraw,
    onSelect,
    onHover(node) {
      container.style.cursor = node ? 'pointer' : 'default'
      onHover(node)
    },
  })

  const graph = new ForceGraph<VaultGraphNode>(container)
    .width(container.clientWidth)
    .height(container.clientHeight)
    .nodeId('id')
    .nodeVisibility(isShown)
    .linkVisibility((link: GraphLinkBlock) => bothEndsBlock(link, isShown))
    .linkColor((link: GraphLinkBlock) => linkColourBlock(view, link))
    .linkWidth((link: GraphLinkBlock) => linkWidthBlock(view, link))
    .nodeCanvasObject((node, ctx, scale) => paintNodeBlock(view, node, ctx, scale))
    .nodePointerAreaPaint(paintNodeAreaBlock)
    .onRenderFramePre((ctx) => { regionFrames = drawGlowsBlock(view, regions, ctx) })
    .onRenderFramePost((ctx, scale) => drawLabelsBlock({
      ctx, view, scale,
      nodes: graph.graphData().nodes,
      from: graph.screen2GraphCoords(0, 0),
      to: graph.screen2GraphCoords(container.clientWidth, container.clientHeight),
    }, regionFrames))
    .onNodeHover(focus.hover)
    // Modifier clicks leave the graph (⌘ side panel / ⌥ explorer). A plain click only picks the note.
    .onNodeClick((node, event) => (event.metaKey || event.altKey ? onLeave(node, event) : focus.toggle(node)))
    .onBackgroundClick(() => {
      onBackground()
      focus.deselect()
    })
    // force-graph only draws: the layout is made beside the page (vaultGraphLayoutBlock).
    .warmupTicks(0)
    .cooldownTicks(0)
    // Notes stay frozen, so a press is only ever a click; the camera is listenToGraphWheelBlock's.
    .enableNodeDrag(false)
    .enablePanInteraction(false)
    .enableZoomInteraction(false)
  const stopWheel = listenToGraphWheelBlock(graph, container)

  const frame = (ms: number) => {
    frameGraphBlock(graph, container, wanted(), ms)
    rest?.wake()
  }
  const show = () => graph.graphData({ nodes: data.nodes, links: data.links })
  if (takeGraphPlacesBlock(data, places)) {
    show()
    setTimeout(() => { if (!hasEnded) frame(0) }, 0)
  } else {
    let isDrawn = false
    settling = settleGraphBlock(layout, data, places, (settled) => {
      if (isDrawn) redraw()
      else show()
      if (!isDrawn || settled) frame(isDrawn ? 600 : 0)
      isDrawn = true
    })
  }
  rest = restingGraphBlock(graph, container, shown)

  /** The picture as large as its box, the same place still in its middle. */
  const fillBox = () => graph.width(container.clientWidth).height(container.clientHeight)
  /** A canvas holds its picture for as long as it has a size: behind another place that was 10 MB of the page
   *  and 30 of the graphics process, for a picture that is drawn again before the next frame. */
  const letPictureGo = () => graph.width(1).height(1)
  if (!shown()) { settling?.hold(true); letPictureGo() }

  return {
    redraw,
    frameNotes(ids: ReadonlySet<string>, ms: number) {
      fitGraphToIdsBlock(graph, container, ids, ms)
      rest?.wake()
    },
    fillBox() {
      if (!shown()) return
      fillBox()
      rest?.wake()
    },
    /** Seen again, or not any more. */
    setShown(isSeen: boolean) {
      settling?.hold(!isSeen)
      if (isSeen) { fillBox(); rest?.wake() }
      else { rest?.sleep(); letPictureGo() }
    },
    end() {
      hasEnded = true
      settling?.stop()
      rest?.end()
      focus.end()
      stopWheel()
      graph._destructor()
    },
  }
}
