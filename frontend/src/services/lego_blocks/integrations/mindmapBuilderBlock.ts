// A note as a mind map, drawn as an Excalidraw scene: a box for each heading and each text under it, and a line
// from every box to the one it belongs to. The boxes are mindmapNodesBlock's, their places mindmapLayoutBlock's.
import type { ParsedExcalidrawScene } from '@/services/lego_blocks/integrations/excalidrawFileBlock'
import { normalizeExcalidrawSceneForInteropBlock } from '@/services/lego_blocks/integrations/excalidrawSceneCompatBlock'
import { extractFirstWikilinkTargetBlock, buildTextElementsSectionBlock } from '@/services/lego_blocks/units/excalidrawWikilinkBlock'
import { buildThinkingSpaceWikilinkHrefBlock } from '@/services/lego_blocks/integrations/obsidianWikilinkBlock'
import { layoutMindmapBlock } from '@/services/lego_blocks/units/mindmapLayoutBlock'
import { MINDMAP_ROOT_ID, mindmapNodesBlock, type MindmapNodeBlock } from '@/services/lego_blocks/units/mindmapNodesBlock'
import { isMindmapVerticalBlock, type MindmapArrowType, type MindmapBuildOptions, type MindmapFontFamily, type MindmapGrowthMode } from '@/services/lego_blocks/units/mindmapOptionsBlock'

export interface MindmapBuildStats {
  sourceLineCount: number
  headingCount: number
  nodeCount: number
  connectionCount: number
}

export interface MindmapBuildResult {
  scene: ParsedExcalidrawScene
  stats: MindmapBuildStats
}

interface NodeRenderRefs {
  rectId: string
  textId: string
}

const ROOT_FILL = '#fff4e6'
const ROOT_STROKE = '#9a3412'
const DEFAULT_BRANCH = { fill: '#e2e8f0', stroke: '#334155' }

const BRANCH_PALETTE = [
  { fill: '#dbeafe', stroke: '#1d4ed8' },
  { fill: '#dcfce7', stroke: '#15803d' },
  { fill: '#fef3c7', stroke: '#b45309' },
  { fill: '#fee2e2', stroke: '#b91c1c' },
  { fill: '#f3e8ff', stroke: '#7e22ce' },
  { fill: '#ccfbf1', stroke: '#0f766e' },
  { fill: '#fce7f3', stroke: '#be185d' },
  { fill: '#e0f2fe', stroke: '#0369a1' },
]

function hashNumber(input: string): number {
  let hash = 0
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0
  }
  return hash || 1
}

function fontFamilyId(family: MindmapFontFamily): number {
  switch (family) {
    case 'excalidraw':
      return 5
    case 'virgil':
      return 1
    case 'cascadia':
      return 3
    case 'helvetica':
    default:
      return 2
  }
}

function deriveNodeColor(branchIndex: number, options: MindmapBuildOptions): { fill: string; stroke: string } {
  if (!options.multicolorBranches) return DEFAULT_BRANCH
  return BRANCH_PALETTE[Math.max(branchIndex, 0) % BRANCH_PALETTE.length] ?? DEFAULT_BRANCH
}

function resolveTextAlign(node: MindmapNodeBlock, parent: MindmapNodeBlock | null, options: MindmapBuildOptions): 'left' | 'right' | 'center' {
  if (options.centerText) return 'center'
  if (isMindmapVerticalBlock(options.growthMode)) return node.kind === 'root' ? 'center' : 'left'
  if (!parent) return 'center'

  const nodeCenterX = node.x + node.width / 2
  const parentCenterX = parent.x + parent.width / 2
  return nodeCenterX >= parentCenterX ? 'left' : 'right'
}

function buildArrowPoints(params: {
  arrowType: MindmapArrowType
  dx: number
  dy: number
  orientation: 'horizontal' | 'vertical'
  isRadialRootArrow: boolean
}): Array<[number, number]> {
  const { arrowType, dx, dy, orientation, isRadialRootArrow } = params

  if (arrowType === 'straight') {
    return [
      [0, 0],
      [dx, dy],
    ]
  }

  if (arrowType === 'elbow') {
    if (orientation === 'vertical') {
      const midY = dy / 2
      return [
        [0, 0],
        [0, midY],
        [dx, midY],
        [dx, dy],
      ]
    }
    const midX = dx / 2
    return [
      [0, 0],
      [midX, 0],
      [midX, dy],
      [dx, dy],
    ]
  }

  if (isRadialRootArrow) {
    return [
      [0, 0],
      [dx * (2 / 3), dy * 0.75],
      [dx, dy],
    ]
  }

  return [
    [0, 0],
    [dx / 3, dy * 0.25],
    [dx * (2 / 3), dy * 0.75],
    [dx, dy],
  ]
}

function toScriptGrowthMode(mode: MindmapGrowthMode): string {
  switch (mode) {
    case 'radial':
      return 'Radial'
    case 'right-facing':
      return 'Right-facing'
    case 'left-facing':
      return 'Left-facing'
    case 'right-left':
      return 'Right-Left'
    case 'up-facing':
      return 'Up-facing'
    case 'down-facing':
      return 'Down-facing'
    default:
      return 'Right-Left'
  }
}

function buildNodeCustomData(node: MindmapNodeBlock, options: MindmapBuildOptions): Record<string, unknown> {
  const data: Record<string, unknown> = {
    mindmapOrder: node.order,
  }

  if (node.id === MINDMAP_ROOT_ID) {
    data.growthMode = toScriptGrowthMode(options.growthMode)
    data.autoLayoutDisabled = false
    data.arrowType = options.arrowType
    data.centerText = options.centerText
    data.maxWrapWidth = options.maxWrapWidth
    data.multicolor = options.multicolorBranches
    data.boxChildren = options.boxNodes
    data.roundedCorners = options.roundedCorners
  }

  if (node.depth === 1) {
    data.mindmapNew = false
  }

  return data
}

function buildScene(nodes: MindmapNodeBlock[], options: MindmapBuildOptions): ParsedExcalidrawScene {
  const nodesById = new Map(nodes.map(node => [node.id, node]))
  const nodeRenderRefs = new Map<string, NodeRenderRefs>()
  const elements: Array<Record<string, unknown>> = []
  let sequence = 0
  const textFamily = fontFamilyId(options.fontFamily)

  const nextId = (prefix: string): string => {
    sequence += 1
    return `${prefix}_${sequence}`
  }

  for (const node of nodes) {
    const parent = node.parentId ? nodesById.get(node.parentId) ?? null : null
    const isRoot = node.id === MINDMAP_ROOT_ID
    const rectId = nextId('node')
    const textId = nextId('text')

    const colors = isRoot ? { fill: ROOT_FILL, stroke: ROOT_STROKE } : deriveNodeColor(node.branchIndex, options)
    const textAlign = resolveTextAlign(node, parent, options)
    const textPadding = textAlign === 'center' ? 12 : 16
    const nodeCustomData = buildNodeCustomData(node, options)
    const wikilinkTarget = extractFirstWikilinkTargetBlock(node.text)
    const linkUrl = wikilinkTarget ? buildThinkingSpaceWikilinkHrefBlock(wikilinkTarget) : null

    elements.push({
      id: rectId,
      type: 'rectangle',
      x: node.x,
      y: node.y,
      width: node.width,
      height: node.height,
      strokeColor: colors.stroke,
      backgroundColor: options.boxNodes ? colors.fill : 'transparent',
      fillStyle: 'solid',
      strokeWidth: options.boxNodes ? 2 : 1,
      roughness: 0,
      opacity: 100,
      angle: 0,
      roundness: options.boxNodes && options.roundedCorners ? { type: 3 } : null,
      boundElements: [{ id: textId, type: 'text' }],
      isDeleted: false,
      groupIds: [],
      seed: hashNumber(`seed:${rectId}`),
      version: 1,
      versionNonce: hashNumber(`nonce:${rectId}`),
      customData: nodeCustomData,
      link: linkUrl,
    })

    elements.push({
      id: textId,
      type: 'text',
      x: node.x + textPadding,
      y: node.y + 10,
      width: node.width - textPadding * 2,
      height: node.height - 20,
      text: node.text,
      fontSize: node.fontSize,
      fontFamily: textFamily,
      textAlign,
      verticalAlign: 'middle',
      lineHeight: 1.25,
      autoResize: false,
      strokeColor: '#111827',
      backgroundColor: 'transparent',
      fillStyle: 'solid',
      strokeWidth: 1,
      roughness: 0,
      opacity: 100,
      angle: 0,
      containerId: rectId,
      isDeleted: false,
      groupIds: [],
      originalText: node.originalText,
      seed: hashNumber(`seed:${textId}`),
      version: 1,
      versionNonce: hashNumber(`nonce:${textId}`),
      customData: nodeCustomData,
      link: linkUrl,
    })

    nodeRenderRefs.set(node.id, { rectId, textId })
  }

  for (const node of nodes) {
    if (!node.parentId) continue
    const parent = nodesById.get(node.parentId)
    if (!parent) continue

    const arrowId = nextId('arrow')
    const colors = deriveNodeColor(node.branchIndex, options)
    const parentRefs = nodeRenderRefs.get(parent.id)
    const nodeRefs = nodeRenderRefs.get(node.id)

    const parentCenterX = parent.x + parent.width / 2
    const parentCenterY = parent.y + parent.height / 2
    const childCenterX = node.x + node.width / 2
    const childCenterY = node.y + node.height / 2

    const isVerticalOrientation = isMindmapVerticalBlock(options.growthMode)
    const isRadialRootArrow = options.growthMode === 'radial' && parent.id === MINDMAP_ROOT_ID

    let sX = parentCenterX
    let sY = parentCenterY
    let eX = childCenterX
    let eY = childCenterY
    let orientation: 'horizontal' | 'vertical' = 'horizontal'

    if (isVerticalOrientation) {
      orientation = 'vertical'
      const isChildDown = childCenterY > parentCenterY
      sX = parentCenterX
      sY = isChildDown ? parent.y + parent.height : parent.y
      eX = childCenterX
      eY = isChildDown ? node.y : node.y + node.height
    } else {
      orientation = 'horizontal'
      const isChildRight = childCenterX > parentCenterX
      sX = isRadialRootArrow
        ? parentCenterX
        : isChildRight
          ? parent.x + parent.width
          : parent.x
      sY = parentCenterY
      eX = isChildRight ? node.x : node.x + node.width
      eY = childCenterY
    }

    const dx = eX - sX
    const dy = eY - sY

    elements.push({
      id: arrowId,
      type: 'arrow',
      x: sX,
      y: sY,
      width: dx,
      height: dy,
      points: buildArrowPoints({
        arrowType: options.arrowType,
        dx,
        dy,
        orientation,
        isRadialRootArrow,
      }),
      strokeColor: colors.stroke,
      backgroundColor: 'transparent',
      fillStyle: 'solid',
      strokeWidth: 2,
      roughness: 0,
      opacity: 100,
      angle: 0,
      roundness: options.arrowType === 'curved' ? { type: 2 } : null,
      startBinding: parentRefs ? { elementId: parentRefs.rectId } : null,
      endBinding: nodeRefs ? { elementId: nodeRefs.rectId } : null,
      startArrowhead: null,
      endArrowhead: null,
      isDeleted: false,
      groupIds: [],
      seed: hashNumber(`seed:${arrowId}`),
      version: 1,
      versionNonce: hashNumber(`nonce:${arrowId}`),
      customData: { isBranch: true },
    })
  }

  return normalizeExcalidrawSceneForInteropBlock({
    elements,
    appState: {
      viewBackgroundColor: '#ffffff',
      gridSize: 20,
    },
  })
}

export function buildMindmapSceneFromMarkdownBlock(
  markdown: string,
  sourcePath: string,
  options: MindmapBuildOptions,
): MindmapBuildResult {
  const graph = mindmapNodesBlock(markdown, sourcePath, options)
  layoutMindmapBlock(graph.nodes, options)

  return {
    scene: buildScene(graph.nodes, options),
    stats: {
      sourceLineCount: markdown.replace(/\r/g, '').split('\n').length,
      headingCount: graph.headingCount,
      nodeCount: graph.nodes.length,
      connectionCount: Math.max(graph.nodes.length - 1, 0),
    },
  }
}

export function serializeMindmapSceneToMarkdownBlock(scene: ParsedExcalidrawScene): string {
  const json = JSON.stringify(scene, null, 2)
  const textElements = buildTextElementsSectionBlock(scene.elements)
  return `---\n\nexcalidraw-plugin: parsed\ntags: [excalidraw]\n\n---\n==⚠  Switch to EXCALIDRAW VIEW in the MORE OPTIONS menu of this document. ⚠==\n\n# Excalidraw Data\n\n## Text Elements\n${textElements}\n%%\n## Drawing\n\`\`\`json\n${json}\n\`\`\`\n%%\n`
}

export function suggestMindmapOutputPathBlock(inputPath: string): string {
  const lastSlash = inputPath.lastIndexOf('/')
  const dir = lastSlash >= 0 ? inputPath.slice(0, lastSlash) : ''
  const filename = lastSlash >= 0 ? inputPath.slice(lastSlash + 1) : inputPath
  const stem = filename.replace(/\.md$/i, '')
  const outputName = `${stem} (mindmap full text).excalidraw.md`
  return dir ? `${dir}/${outputName}` : outputName
}
