// The names on the vault graph, drawn over everything in one pass with greedy collision rejection: a
// label that would overlap one already placed is not drawn. Region names come first, then hovered >
// neighbors > degree, so dense clusters stay readable instead of smearing.

import { insideBlock, placeNamesBlock, rectsOverlap, wrapLabelLines, type LabelRect } from '@/components/lego_blocks/units/canvasLabelBlock'
import { projectNamesBlock, spotOfRegionBlock, type ClusterRegionFrame } from '@/components/lego_blocks/units/vaultGraphRegionsBlock'
import { nodeShownBlock, vaultGraphEmphasisMatch, type VaultGraphViewBlock } from '@/components/lego_blocks/units/vaultGraphViewBlock'
import { graphColoursBlock } from '@/services/lego_blocks/units/chartPaletteBlock'
import { readTextGrowthBlock } from '@/services/lego_blocks/units/systemTextSizeBlock'
import { nodeRadiusBlock, regionGroupOf } from '@/services/lego_blocks/units/vaultGraphForcesBlock'
import type { VaultGraphNode } from '@/services/orchestrators/vaultGraphOrch'

const LABEL_MAX_CHARS = 30
/** Idle labels fade in across this zoom range; below it only hover labels show. */
const IDLE_LABEL_ZOOM_IN = 0.9
const IDLE_LABEL_ZOOM_FULL = 1.6
const MAX_HOVER_LABELS = 24
/** Region labels start fading past this zoom; nodes' own labels take over. */
const REGION_LABEL_ZOOM_FADE_START = 1.4
/** Longest a region label line may run before wrapping, in screen px. */
const REGION_LABEL_MAX_WIDTH_PX = 200

/** One frame: what is drawn on, how, and the part of the graph that is in sight, in its own units. */
export interface GraphLabelFrameBlock {
  ctx: CanvasRenderingContext2D
  view: VaultGraphViewBlock
  scale: number
  nodes: VaultGraphNode[]
  from: { x: number; y: number }
  to: { x: number; y: number }
}

function truncateTitle(title: string): string {
  return title.length > LABEL_MAX_CHARS ? `${title.slice(0, LABEL_MAX_CHARS - 1)}…` : title
}

const byLinks = (a: VaultGraphNode, b: VaultGraphNode) => b.degree - a.degree

function isOnScreen({ from, to, scale }: GraphLabelFrameBlock, n: VaultGraphNode): boolean {
  const margin = 20 / scale
  return (n.x ?? 0) > from.x - margin && (n.x ?? 0) < to.x + margin && (n.y ?? 0) > from.y - margin && (n.y ?? 0) < to.y + margin
}

/** Text with a halo, so that it reads on whatever is under it; x and y in the graph's units, the text in screen
 *  pixels. The font never follows the zoom: the browser keeps each new size of the system font, some 0.8 MB of it. */
function writeBlock({ ctx, view, scale }: GraphLabelFrameBlock, lines: string[], x: number, y: number, lineHeight: number, alpha: number, fill: string): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(1 / scale, 1 / scale)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.globalAlpha = alpha
  ctx.strokeStyle = graphColoursBlock(view.isDark).labelHalo
  ctx.lineWidth = 3
  ctx.lineJoin = 'round'
  ctx.fillStyle = fill
  lines.forEach((line, at) => {
    ctx.strokeText(line, 0, at * lineHeight)
    ctx.fillText(line, 0, at * lineHeight)
  })
  ctx.restore()
}

/** `isFocus`: the note under the pointer, whose name is drawn whatever is there. */
function placeNodeLabel(frame: GraphLabelFrameBlock, placed: LabelRect[], node: VaultGraphNode, alpha: number, isFocus = false): void {
  const { ctx, view, scale, from, to } = frame
  const fontSize = (isFocus ? 12.5 : 11) * readTextGrowthBlock().small
  ctx.font = `${isFocus ? '600 ' : ''}${fontSize}px ui-sans-serif, system-ui, sans-serif`
  const text = truncateTitle(node.title)
  const width = ctx.measureText(text).width / scale
  const pad = 3 / scale
  const x = insideBlock(node.x ?? 0, width / 2 + pad, from.x, to.x)
  const y = (node.y ?? 0) + nodeRadiusBlock(node) + 2 / scale
  const rect: LabelRect = { x0: x - width / 2 - pad, y0: y - pad, x1: x + width / 2 + pad, y1: y + fontSize / scale + pad }
  if (!isFocus && placed.some(other => rectsOverlap(rect, other))) return
  placed.push(rect)
  const colours = graphColoursBlock(view.isDark)
  writeBlock(frame, [text], x, y, fontSize, alpha, isFocus ? colours.labelFocus : colours.label)
}

/**
 * Region names claim their rects first, so node labels route around them. Small caps with light
 * tracking, fading out as you zoom in and note labels take over — map-style, not UI-style.
 */
function drawRegionNames(frame: GraphLabelFrameBlock, placed: LabelRect[], regions: ClusterRegionFrame[]): void {
  const { ctx, view, scale, nodes, from, to } = frame
  // A project has one name; the folder of the note under the pointer is named by itself.
  const focused = view.focusId === null || view.dimEase < 0.5 ? undefined : nodes.find(n => n.id === view.focusId)
  const own = focused && regions.find(({ key }) => key === regionGroupOf(focused).key)
  if (regions.length === 0 || (!own && view.dimEase >= 0.5)) return
  const zoomFade = scale <= REGION_LABEL_ZOOM_FADE_START ? 1 : Math.max(0.2, 1 - (scale - REGION_LABEL_ZOOM_FADE_START) / 2.2)
  // Dark canvas needs more punch than the light one to read at all.
  const alpha = (view.isDark ? 0.72 : 0.55) * zoomFade * Math.abs(1 - 2 * view.dimEase) * (view.emphasis.mode === 'none' ? 1 : 0.45)
  if (alpha <= 0.04) return

  const trackedCtx = ctx as CanvasRenderingContext2D & { letterSpacing?: string }
  const canTrack = 'letterSpacing' in trackedCtx
  if (canTrack) trackedCtx.letterSpacing = '1.5px'
  const grown = readTextGrowthBlock().small
  const fontSize = 11.5 * grown
  const lineHeight = fontSize * 1.18
  ctx.font = `600 ${fontSize}px ui-sans-serif, system-ui, sans-serif`
  const measure = (text: string) => {
    const { lines, width } = wrapLabelLines(ctx, text.toUpperCase(), REGION_LABEL_MAX_WIDTH_PX * grown)
    return { lines, width: width / scale }
  }
  const seen = regions.filter(({ cx, top, bottom }) => cx > from.x && cx < to.x && bottom > from.y && top < to.y)
  const dots = nodes.filter(n => nodeShownBlock(view, n) && isOnScreen(frame, n))
  const dotsUnder = (rect: LabelRect) => dots.filter(n => {
    const reach = nodeRadiusBlock(n)
    return (n.x ?? 0) + reach > rect.x0 && (n.x ?? 0) - reach < rect.x1 && (n.y ?? 0) + reach > rect.y0 && (n.y ?? 0) - reach < rect.y1
  }).length
  const names = own ? [{ name: own.label, spots: [spotOfRegionBlock(own)] }] : projectNamesBlock(seen)
  for (const { lines, x, rect } of placeNamesBlock(names, measure, lineHeight / scale, 3 / scale, dotsUnder, { from, to })) {
    if (rect.x1 < from.x || rect.x0 > to.x || rect.y1 < from.y || rect.y0 > to.y) continue
    placed.push(rect)
    writeBlock(frame, lines, x, rect.y0 + 3 / scale, lineHeight, alpha, graphColoursBlock(view.isDark).labelRegion)
  }
  if (canTrack) trackedCtx.letterSpacing = '0px'
}

export function drawLabelsBlock(frame: GraphLabelFrameBlock, regions: ClusterRegionFrame[]): void {
  const { view, scale, nodes } = frame
  const placed: LabelRect[] = []
  const inSight = (n: VaultGraphNode) => nodeShownBlock(view, n) && isOnScreen(frame, n)
  drawRegionNames(frame, placed, regions)

  if (view.focusId !== null && view.dimEase > 0.05) {
    const focusNode = nodes.find(n => n.id === view.focusId)
    if (focusNode && nodeShownBlock(view, focusNode)) placeNodeLabel(frame, placed, focusNode, Math.min(1, view.dimEase * 1.4), true)
    const neighbors = nodes.filter(n => view.focusNeighbors.has(n.id) && inSight(n)).sort(byLinks).slice(0, MAX_HOVER_LABELS)
    for (const node of neighbors) placeNodeLabel(frame, placed, node, 0.8 * view.dimEase)
    return
  }

  // Idle: labels surface progressively with zoom, most-linked first.
  // A lens keeps a handful of names visible at any zoom — the lit
  // notes are the whole point of looking.
  const hasLens = view.emphasis.mode !== 'none'
  if (!hasLens && scale < IDLE_LABEL_ZOOM_IN) return
  const zoomK = Math.max(hasLens ? 0.15 : 0, Math.min(1, (scale - IDLE_LABEL_ZOOM_IN) / (IDLE_LABEL_ZOOM_FULL - IDLE_LABEL_ZOOM_IN)))
  const budget = Math.round(8 + zoomK * 52)
  // Under a lens, only lit notes deserve names.
  const deserves = (n: VaultGraphNode) => (hasLens ? vaultGraphEmphasisMatch(view.emphasis, n) : n.degree >= 2 || scale > 3)
  const alpha = (0.35 + 0.45 * zoomK) * (1 - view.dimEase)
  for (const node of nodes.filter(n => inSight(n) && deserves(n)).sort(byLinks).slice(0, budget)) placeNodeLabel(frame, placed, node, alpha)
}
