// Paints the vault graph's notes and links, from how it is being looked at (vaultGraphViewBlock).
// Node color encodes the vault container; a warm ember halo encodes how recently an AI session
// plausibly touched the note.

import { bothEndsBlock, dimmedBlock, linkTouchesBlock, vaultGraphEmphasisMatch, type GraphLinkBlock, type VaultGraphViewBlock } from '@/components/lego_blocks/units/vaultGraphViewBlock'
import { GRAPH_LINK_BLOCK, GRAPH_LINK_LIT_BLOCK, GRAPH_NODE_BLOCK, graphColoursBlock, rgbBlock, rgbaBlock } from '@/services/lego_blocks/units/chartPaletteBlock'
import { nodeRadiusBlock } from '@/services/lego_blocks/units/vaultGraphForcesBlock'
import type { VaultGraphNode } from '@/services/orchestrators/vaultGraphOrch'

const NODE_ALPHA = 0.92
const DIM_NODE_ALPHA = 0.16
const LINK_ALPHA = 0.12
const FOCUS_LINK_ALPHA = 0.5
const DIM_LINK_ALPHA = 0.035

// Floor on a node's on-screen radius (px). Below the fit-all zoom the world
// radius maps to sub-pixel dots, so we lift each node to at least this many
// screen pixels (÷ zoom converts px back to world units) — legible when zoomed
// out without inflating when in. Two tiers, because the floor cuts both ways:
//   - Orphan notes (no links) sit far apart in the outer ring, so a generous
//     floor makes them clearly visible with no overlap risk.
//   - Linked notes pack into tight clusters, so the SAME floor would fuse them
//     into blobs. They get a much smaller floor and keep their true (small)
//     size, so cluster members stay individually resolvable.
const MIN_SCREEN_NODE_PX_ORPHAN = 2.2
const MIN_SCREEN_NODE_PX_LINKED = 1.3

function drawnNodeRadius(node: VaultGraphNode, scale: number): number {
  const floorPx = node.degree > 0 ? MIN_SCREEN_NODE_PX_LINKED : MIN_SCREEN_NODE_PX_ORPHAN
  return Math.max(nodeRadiusBlock(node), floorPx / scale)
}

export function linkColourBlock(view: VaultGraphViewBlock, link: GraphLinkBlock): string {
  // Frozen selection links: always cyan, on top of any hover dim, so the
  // selected note's connections stay legible while you explore.
  if (view.selectedId !== null && linkTouchesBlock(link, view.selectedId)) return rgbaBlock(graphColoursBlock(view.isDark).neighbour, 0.85)
  if (view.dimEase > 0 && view.focusId !== null) {
    return rgbaBlock(GRAPH_LINK_LIT_BLOCK, dimmedBlock(view, LINK_ALPHA, linkTouchesBlock(link, view.focusId) ? FOCUS_LINK_ALPHA : DIM_LINK_ALPHA))
  }
  if (view.emphasis.mode !== 'none') {
    const bothMatch = bothEndsBlock(link, node => vaultGraphEmphasisMatch(view.emphasis, node))
    return rgbaBlock(GRAPH_LINK_LIT_BLOCK, bothMatch ? 0.25 : DIM_LINK_ALPHA)
  }
  return rgbaBlock(GRAPH_LINK_BLOCK, LINK_ALPHA)
}

export function linkWidthBlock(view: VaultGraphViewBlock, link: GraphLinkBlock): number {
  if (view.selectedId !== null && linkTouchesBlock(link, view.selectedId)) return 1.3
  if (view.dimEase === 0 || view.focusId === null) return 0.6
  return linkTouchesBlock(link, view.focusId) ? dimmedBlock(view, 0.6, 1.1) : 0.6
}

function ring(ctx: CanvasRenderingContext2D, node: VaultGraphNode, radius: number, colour: string, width: number): void {
  ctx.beginPath()
  ctx.arc(node.x ?? 0, node.y ?? 0, radius, 0, 2 * Math.PI)
  ctx.strokeStyle = colour
  ctx.lineWidth = width
  ctx.stroke()
}

function disc(ctx: CanvasRenderingContext2D, node: VaultGraphNode, radius: number, colour: string): void {
  ctx.beginPath()
  ctx.arc(node.x ?? 0, node.y ?? 0, radius, 0, 2 * Math.PI)
  ctx.fillStyle = colour
  ctx.fill()
}

export function paintNodeBlock(view: VaultGraphViewBlock, node: VaultGraphNode, ctx: CanvasRenderingContext2D, scale: number): void {
  const r = drawnNodeRadius(node, scale)
  const colours = graphColoursBlock(view.isDark)
  const isSelected = view.selectedId === node.id
  const isFocused = view.focusId !== null && (node.id === view.focusId || view.focusNeighbors.has(node.id))
  /** In the frozen selection subgraph: the selected note or one of its neighbors */
  const inSelection = view.selectedId !== null && (isSelected || view.selectedNeighbors.has(node.id))
  const hasLens = view.emphasis.mode !== 'none'
  const lensMatch = vaultGraphEmphasisMatch(view.emphasis, node)
  // A lens recedes non-matching notes; hover focus then recedes
  // everything outside the neighborhood on top of that. The frozen
  // selection subgraph is exempt — it stays lit beneath the live hover.
  let alpha = lensMatch ? NODE_ALPHA : DIM_NODE_ALPHA
  let haloScale = lensMatch ? 1 : 0
  if (view.dimEase > 0 && !isFocused && !inSelection) {
    alpha = Math.min(alpha, dimmedBlock(view, NODE_ALPHA, DIM_NODE_ALPHA))
    haloScale = Math.min(haloScale, 1 - view.dimEase)
  }

  // AI-heat halo is an on-demand lens, not ambient chrome: at rest the
  // graph is plain project colors. It lights up only under an active
  // AI-activity selection (day/session/window/unabsorbed), so selecting
  // sessions is what surfaces the AI-touch glow.
  if (hasLens && node.heat > 0.04 && haloScale > 0.05) {
    disc(ctx, node, r * (1.8 + node.heat * 2.2), rgbaBlock(colours.picked, 0.32 * node.heat * haloScale))
  }

  // Birth flash: during replay, a just-born note gets a bright ring
  // so growth reads as sparks appearing, not dots fading in.
  const sinceBirth = view.scrubMs - node.birthMs
  if (view.playing && sinceBirth >= 0 && sinceBirth < view.flashWindowMs) {
    const k = 1 - sinceBirth / view.flashWindowMs
    ring(ctx, node, r + 2.5 * k, rgbaBlock(colours.born, 0.85 * k), 1.2 / scale + 0.4)
  }

  // The selected note fills ember-orange; its neighbors keep their
  // project color but pick up a cyan ring below.
  ctx.globalAlpha = alpha
  disc(ctx, node, r, isSelected ? rgbBlock(colours.picked) : view.colors.get(node.project) ?? GRAPH_NODE_BLOCK)
  ctx.globalAlpha = 1

  // Frozen selection neighbor: cyan ring marks it as connected to the
  // selected note, distinct from the live hover highlight.
  if (inSelection && !isSelected) ring(ctx, node, r + 1.8, rgbaBlock(colours.neighbour, 0.95), 1.1 / scale + 0.35)
  // Lens matches carry an ember ring so "lit" reads even at far zoom.
  if (hasLens && lensMatch && haloScale > 0.05) ring(ctx, node, r + 1.2, rgbaBlock(colours.picked, 0.7 * haloScale), 0.8 / scale + 0.3)
  if (view.hover === node) ring(ctx, node, r + 1.6, rgbaBlock(colours.hover, 0.9 * view.dimEase), 1 / scale + 0.3)
  // Standing selection: a crisp ember ring so the picked note stays
  // marked after hover ends and through pan/zoom.
  if (isSelected) ring(ctx, node, r + 2.4, rgbaBlock(colours.picked, 0.95), 1.4 / scale + 0.4)
}

/** Where the pointer finds a note: a little more than is drawn. */
export const paintNodeAreaBlock = (node: VaultGraphNode, colour: string, ctx: CanvasRenderingContext2D, scale: number): void =>
  disc(ctx, node, drawnNodeRadius(node, scale) + 3, colour)
