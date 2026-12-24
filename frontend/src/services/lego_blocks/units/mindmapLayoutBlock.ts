// Where every box of a mind map stands, for each way a map can grow: around the root, to the sides, up or
// down. Sizes come in with the boxes; their places are written onto them. Pure.
import { MINDMAP_ROOT_ID, type MindmapNodeBlock } from './mindmapNodesBlock'
import type { MindmapBuildOptions } from './mindmapOptionsBlock'

/** The way brothers are stacked: one under the other, or side by side. */
type Axis = 'height' | 'width'

interface LayoutContext {
  nodesById: Map<string, MindmapNodeBlock>
  childrenByParent: Map<string, MindmapNodeBlock[]>
  /** The room each box and all under it takes, worked out once. */
  spans: Record<Axis, Map<string, number>>
}

const LAYOUT_DEFAULTS = {
  GAP_X: 480,
  GAP_Y: 100,
  GAP_MULTIPLIER: 0.6,
  ROOT_RADIUS_FACTOR: 0.8,
  MIN_RADIUS: 350,
  RADIAL_ASPECT_RATIO: 0.7,
  RADIAL_POLE_GAP_BONUS: 2.0,
  RADIAL_START_ANGLE: 280,
  RADIAL_MAX_SWEEP: 340,
  DIRECTIONAL_ARC_SPAN_RADIANS: 1.0,
  GAP_MULTIPLIER_DIRECTIONAL: 1.5,
  RADIUS_PADDING_PER_NODE: 7,
}

const VERTICAL_EXTRA_GAP = 48

const AXIS_GAP: Record<Axis, number> = { height: LAYOUT_DEFAULTS.GAP_Y, width: LAYOUT_DEFAULTS.GAP_X }

function getVerticalGapForDepth(depth: number): number {
  if (depth <= 1) return 5
  if (depth === 2) return 8
  let a = 5
  let b = 8
  for (let i = 3; i <= depth; i += 1) {
    const c = a + b
    a = b
    b = c
  }
  return b
}

function buildLayoutContext(nodes: MindmapNodeBlock[]): LayoutContext {
  const nodesById = new Map(nodes.map(node => [node.id, node]))
  const childrenByParent = new Map<string, MindmapNodeBlock[]>()

  for (const node of nodes) {
    if (!node.parentId) continue
    const children = childrenByParent.get(node.parentId) ?? []
    children.push(node)
    childrenByParent.set(node.parentId, children)
  }

  for (const [, children] of childrenByParent) {
    children.sort((a, b) => a.order - b.order)
  }

  return {
    nodesById,
    childrenByParent,
    spans: { height: new Map<string, number>(), width: new Map<string, number>() },
  }
}

/** The space after a box, before the next one beside it: small after a box with nothing under it. */
function gapAfter(child: MindmapNodeBlock, axis: Axis, ctx: LayoutContext): number {
  return ctx.childrenByParent.has(child.id)
    ? AXIS_GAP[axis]
    : Math.round(child.fontSize * LAYOUT_DEFAULTS.GAP_MULTIPLIER)
}

/** How much room a box and everything under it takes along one axis. */
function subtreeSpan(node: MindmapNodeBlock, axis: Axis, ctx: LayoutContext): number {
  const cached = ctx.spans[axis].get(node.id)
  if (cached != null) return cached

  const children = ctx.childrenByParent.get(node.id) ?? []
  let childrenSpan = 0
  children.forEach((child, i) => {
    childrenSpan += subtreeSpan(child, axis, ctx)
    if (i < children.length - 1) childrenSpan += gapAfter(child, axis, ctx)
  })

  const total = Math.max(node[axis], childrenSpan)
  ctx.spans[axis].set(node.id, total)
  return total
}

/** Branches to a side: each box's children stand beside it, one under the other. */
function layoutSideways(node: MindmapNodeBlock, targetX: number, targetCenterY: number, side: 1 | -1, ctx: LayoutContext): void {
  node.x = side === 1 ? targetX : targetX - node.width
  node.y = targetCenterY - node.height / 2

  let currentY = targetCenterY - subtreeSpan(node, 'height', ctx) / 2
  for (const child of ctx.childrenByParent.get(node.id) ?? []) {
    const childHeight = subtreeSpan(child, 'height', ctx)
    const childX = side === 1 ? node.x + node.width + LAYOUT_DEFAULTS.GAP_X : node.x - LAYOUT_DEFAULTS.GAP_X
    layoutSideways(child, childX, currentY + childHeight / 2, side, ctx)
    currentY += childHeight + gapAfter(child, 'height', ctx)
  }
}

/** Branches up or down: each box's children stand under (or over) it, side by side, further apart the deeper they are. */
function layoutUpDown(node: MindmapNodeBlock, targetCenterX: number, targetY: number, direction: 1 | -1, ctx: LayoutContext, depth = 1): void {
  node.x = targetCenterX - node.width / 2
  node.y = direction === 1 ? targetY : targetY - node.height

  let currentX = targetCenterX - subtreeSpan(node, 'width', ctx) / 2
  const gapY = LAYOUT_DEFAULTS.GAP_Y + VERTICAL_EXTRA_GAP + getVerticalGapForDepth(depth + 1)
  for (const child of ctx.childrenByParent.get(node.id) ?? []) {
    const childWidth = subtreeSpan(child, 'width', ctx)
    const childY = direction === 1 ? node.y + node.height + gapY : node.y - gapY
    layoutUpDown(child, currentX + childWidth / 2, childY, direction, ctx, depth + 1)
    currentX += childWidth + gapAfter(child, 'width', ctx)
  }
}

function radialL1Distribution(nodes: MindmapNodeBlock[], root: MindmapNodeBlock, ctx: LayoutContext, options: MindmapBuildOptions): void {
  const count = nodes.length
  if (count === 0) return

  const rootCenter = { x: root.x + root.width / 2, y: root.y + root.height / 2 }
  const l1Metrics = nodes.map(node => subtreeSpan(node, 'height', ctx))

  const startAngle = LAYOUT_DEFAULTS.RADIAL_START_ANGLE
  const maxSweep = options.fillSweep
    ? LAYOUT_DEFAULTS.RADIAL_MAX_SWEEP
    : Math.min((LAYOUT_DEFAULTS.RADIAL_MAX_SWEEP / 8) * count, LAYOUT_DEFAULTS.RADIAL_MAX_SWEEP)

  const minRadiusY = Math.max(
    Math.round(Math.max(root.height, root.width) * LAYOUT_DEFAULTS.ROOT_RADIUS_FACTOR * 1.5),
    LAYOUT_DEFAULTS.MIN_RADIUS,
  )
  const minRadiusX = minRadiusY * LAYOUT_DEFAULTS.RADIAL_ASPECT_RATIO

  const baseGap = LAYOUT_DEFAULTS.GAP_Y * 2

  let simAngle = startAngle
  let totalRequiredSpan = 0

  const simulated = nodes.map((node, index) => {
    const rad = (simAngle * Math.PI) / 180
    const localR = (minRadiusX * minRadiusY) / Math.sqrt(
      Math.pow(minRadiusY * Math.cos(rad), 2) + Math.pow(minRadiusX * Math.sin(rad), 2),
    )

    const sinComp = Math.abs(Math.sin(rad))
    const cosComp = Math.abs(Math.cos(rad))
    const effSize = node.width * sinComp + l1Metrics[index] * cosComp
    const nodeSpan = (effSize / Math.max(localR, 1e-6)) * (180 / Math.PI)

    const isLast = index === nodes.length - 1
    const dynamicGapPx = isLast ? 0 : baseGap * (1 + sinComp * LAYOUT_DEFAULTS.RADIAL_POLE_GAP_BONUS)
    const gapSpan = (dynamicGapPx / Math.max(localR, 1e-6)) * (180 / Math.PI)

    const totalSpan = nodeSpan + gapSpan
    simAngle += totalSpan
    totalRequiredSpan += totalSpan

    return { node, nodeSpan, gapSpan }
  })

  let finalRadiusY = minRadiusY
  let angleExpansion = 1

  if (totalRequiredSpan > maxSweep) {
    const radiusScale = totalRequiredSpan / Math.max(maxSweep, 1e-6)
    finalRadiusY = minRadiusY * radiusScale
    angleExpansion = 1 / Math.max(radiusScale, 1e-6)
  } else if (totalRequiredSpan > 0) {
    angleExpansion = maxSweep / totalRequiredSpan
  }

  const finalRadiusX = finalRadiusY * LAYOUT_DEFAULTS.RADIAL_ASPECT_RATIO
  let currentAngle = startAngle

  for (const entry of simulated) {
    const realNodeSpan = entry.nodeSpan * angleExpansion
    const realGapSpan = entry.gapSpan * angleExpansion
    const placementAngle = currentAngle + realNodeSpan / 2
    const normalized = ((placementAngle % 360) + 360) % 360
    const side: 1 | -1 = normalized > 90 && normalized < 270 ? -1 : 1

    const rad = (placementAngle * Math.PI) / 180
    const localR = (finalRadiusX * finalRadiusY) / Math.sqrt(
      Math.pow(finalRadiusY * Math.cos(rad), 2) + Math.pow(finalRadiusX * Math.sin(rad), 2),
    )

    const targetCenterX = rootCenter.x + localR * Math.cos(rad)
    const targetCenterY = rootCenter.y + localR * Math.sin(rad)

    layoutSideways(entry.node, targetCenterX, targetCenterY, side, ctx)
    currentAngle += realNodeSpan + realGapSpan
  }
}

/**
 * The first boxes on an arc around the root, spread along one axis: `height` for branches to a side (1 is right),
 * `width` for branches up or down (1 is down). The arc is as long as the boxes need, and flat across.
 */
function arcL1Distribution(nodes: MindmapNodeBlock[], root: MindmapNodeBlock, ctx: LayoutContext, axis: Axis, direction: 1 | -1): void {
  const count = nodes.length
  if (count === 0) return

  const sideways = axis === 'height'
  const gap = AXIS_GAP[axis]
  const spans = nodes.map(node => subtreeSpan(node, axis, ctx))
  const contentSpan = spans.reduce((sum, value) => sum + value, 0) + (count - 1) * gap
  const radiusFor = (rootSize: number, needed: number) => Math.max(
    Math.round(rootSize * LAYOUT_DEFAULTS.ROOT_RADIUS_FACTOR),
    LAYOUT_DEFAULTS.MIN_RADIUS,
    needed,
  ) + count * LAYOUT_DEFAULTS.RADIUS_PADDING_PER_NODE
  const along = radiusFor(root[axis], contentSpan / LAYOUT_DEFAULTS.DIRECTIONAL_ARC_SPAN_RADIANS)
  const across = radiusFor(sideways ? root.width : root.height, along * 0.2)
  const [radiusX, radiusY] = sideways ? [across, along] : [along, across]

  const degrees = (length: number) => (length / Math.max(along, 1e-6)) * (180 / Math.PI)
  // Angles are counted from the top, clockwise. Right and down run the one way round, left and up the other.
  const centerAngle = sideways ? (direction === -1 ? 270 : 90) : (direction === -1 ? 0 : 180)
  const gapDeg = degrees(gap * LAYOUT_DEFAULTS.GAP_MULTIPLIER_DIRECTIONAL)
  let currentAngle = centerAngle - direction * (degrees(contentSpan) / 2)

  nodes.forEach((node, i) => {
    const nodeDeg = degrees(spans[i])
    const angle = ((currentAngle + direction * (nodeDeg / 2) - 90) * Math.PI) / 180
    currentAngle += direction * (nodeDeg + gapDeg)

    const x = root.x + root.width / 2 + radiusX * Math.cos(angle)
    const y = root.y + root.height / 2 + radiusY * Math.sin(angle)
    if (sideways) layoutSideways(node, x, y, direction, ctx)
    else layoutUpDown(node, x, y, direction, ctx)
  })
}

/** Place every box by the way the map grows; the root stays where it is. */
export function layoutMindmapBlock(nodes: MindmapNodeBlock[], options: MindmapBuildOptions): void {
  const ctx = buildLayoutContext(nodes)
  const root = ctx.nodesById.get(MINDMAP_ROOT_ID)
  if (!root) return

  const l1Nodes = (ctx.childrenByParent.get(MINDMAP_ROOT_ID) ?? []).slice().sort((a, b) => a.order - b.order)
  if (l1Nodes.length === 0) return

  switch (options.growthMode) {
    case 'radial': {
      radialL1Distribution(l1Nodes, root, ctx, options)
      break
    }
    case 'up-facing': {
      arcL1Distribution(l1Nodes, root, ctx, 'width', -1)
      break
    }
    case 'down-facing': {
      arcL1Distribution(l1Nodes, root, ctx, 'width', 1)
      break
    }
    case 'left-facing': {
      arcL1Distribution(l1Nodes, root, ctx, 'height', -1)
      break
    }
    case 'right-left': {
      const sideForIndex = (index: number): 1 | -1 => {
        if (index < 2) return 1
        if (index < 4) return -1
        return index % 2 === 0 ? 1 : -1
      }
      const rightNodes: MindmapNodeBlock[] = []
      const leftNodes: MindmapNodeBlock[] = []
      for (const node of l1Nodes) {
        if (sideForIndex(node.order) === 1) rightNodes.push(node)
        else leftNodes.push(node)
      }
      if (rightNodes.length > 0) arcL1Distribution(rightNodes, root, ctx, 'height', 1)
      if (leftNodes.length > 0) arcL1Distribution(leftNodes, root, ctx, 'height', -1)
      break
    }
    case 'right-facing':
    default: {
      arcL1Distribution(l1Nodes, root, ctx, 'height', 1)
      break
    }
  }
}
