// The boxes of a mind map: a note's headings read into a tree, one box for each heading and for the text under
// it, and the size each box needs. Where the boxes stand is mindmapLayoutBlock's. Pure.
import { parseMarkdownTableOfContentsBlock } from './markdownTableOfContentsBlock'
import type { MindmapBuildOptions, MindmapFontScale } from './mindmapOptionsBlock'
import { mindmapLineWidthBlock, wrapMindmapTextBlock } from './mindmapTextBlock'

interface HeadingRow {
  level: number
  title: string
  content: string
}

interface HeadingTreeNode {
  title: string
  content: string
  depth: number
  children: HeadingTreeNode[]
}

/** One box of the map: the note itself, a heading, or the text under one. */
export interface MindmapNodeBlock {
  id: string
  parentId: string | null
  kind: 'root' | 'heading' | 'content'
  text: string
  originalText: string
  depth: number
  order: number
  branchIndex: number
  x: number
  y: number
  width: number
  height: number
  fontSize: number
}

export const MINDMAP_ROOT_ID = 'mindmap_root'
/** At this width or more, text is not wrapped. */
const WRAP_WIDTH_MAX = 10000

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

function titleFromPath(path: string): string {
  const name = path.split('/').pop() || path
  return name.replace(/\.md$/i, '').replace(/_/g, ' ').trim() || 'Mindmap'
}

function normalizeBody(body: string): string {
  const text = body.replace(/\r/g, '').trim()
  if (!text) return ''
  // Normalize 3+ consecutive newlines down to 2 (one blank line max)
  const deduped = text.replace(/\n{3,}/g, '\n\n')
  // Collapse single newlines between prose lines into a space — standard Markdown
  // soft-wrap behaviour.  Keep the newline when the next line starts a list item,
  // an indented block, or is itself blank (paragraph break already handled above).
  return deduped
    .replace(/([^\n])\n(?!\n)(?![ \t]*[-*+] |[ \t]*[0-9]+[.)]\s)/g, '$1 ')
    .trim()
}

function fontSizeForDepth(depth: number, scale: MindmapFontScale): number {
  const normal = [36, 28, 20, 16]
  const fibonacci = [68, 42, 26, 16]
  const table = scale === 'fibonacci' ? fibonacci : normal
  return table[Math.min(depth, table.length - 1)]
}

function parseHeadingRows(markdown: string, maxDepth: number): HeadingRow[] {
  const normalized = markdown.replace(/\r/g, '')
  const lines = normalized.split('\n')
  const headings: Array<{ line: number; level: number; title: string }> = []

  // Not every `# …` is one: code and the frontmatter have such lines too.
  const headingLines = new Set(parseMarkdownTableOfContentsBlock(normalized).map(({ line }) => line))
  for (let i = 0; i < lines.length; i += 1) {
    if (!headingLines.has(i + 1)) continue
    const match = lines[i].match(/^(#{1,6})\s+(.+)$/)
    if (!match) continue
    const level = match[1].length
    if (level > maxDepth) continue
    const title = match[2].trim()
    if (!title) continue
    if (title === 'Excalidraw Data') break
    headings.push({ line: i, level, title })
  }

  const rows: HeadingRow[] = []
  for (let i = 0; i < headings.length; i += 1) {
    const current = headings[i]
    const next = headings[i + 1]
    const contentStart = current.line + 1
    const contentEnd = next ? next.line : lines.length
    rows.push({
      level: current.level,
      title: current.title,
      content: normalizeBody(lines.slice(contentStart, contentEnd).join('\n')),
    })
  }
  return rows
}

function buildHeadingTree(rows: HeadingRow[]): HeadingTreeNode[] {
  const root: HeadingTreeNode = { title: '__root__', content: '', depth: 0, children: [] }
  const stack: HeadingTreeNode[] = [root]

  for (const row of rows) {
    while (stack.length > 1 && row.level <= stack[stack.length - 1].depth) {
      stack.pop()
    }
    const node: HeadingTreeNode = {
      title: row.title,
      content: row.content,
      depth: row.level,
      children: [],
    }
    stack[stack.length - 1].children.push(node)
    stack.push(node)
  }

  return root.children
}

function createGraphNodes(tree: HeadingTreeNode[], sourcePath: string, options: MindmapBuildOptions): { nodes: MindmapNodeBlock[]; headingCount: number } {
  const nodes: MindmapNodeBlock[] = []
  const orderCounter = new Map<string, number>()
  let seq = 0

  const nextId = (prefix: string): string => {
    seq += 1
    return `${prefix}_${seq}`
  }

  const nextOrder = (parentId: string): number => {
    const current = orderCounter.get(parentId) ?? 0
    orderCounter.set(parentId, current + 1)
    return current
  }

  const toScriptNodeLabel = (rawText: string): string => {
    const text = rawText.trim()
    if (!text) return text
    if (text.startsWith('📍[[') && text.endsWith(']]')) return text
    return `📍[[${text}]]`
  }

  const root: MindmapNodeBlock = {
    id: MINDMAP_ROOT_ID,
    parentId: null,
    kind: 'root',
    text: toScriptNodeLabel(titleFromPath(sourcePath)),
    originalText: '',
    depth: 0,
    order: 0,
    branchIndex: 0,
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    fontSize: 0,
  }
  nodes.push(root)

  let headingCount = 0

  const emit = (heading: HeadingTreeNode, parentId: string, depth: number, branchIndex: number) => {
    const headingId = nextId('heading')
    headingCount += 1

    nodes.push({
      id: headingId,
      parentId,
      kind: 'heading',
      text: toScriptNodeLabel(heading.title),
      originalText: '',
      depth,
      order: nextOrder(parentId),
      branchIndex,
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      fontSize: 0,
    })

    let childParentId = headingId
    let childDepth = depth + 1

    if (options.includeFullText && heading.content) {
      const contentId = nextId('content')
      nodes.push({
        id: contentId,
        parentId: headingId,
        kind: 'content',
        text: heading.content,
        originalText: '',
        depth: depth + 1,
        order: nextOrder(headingId),
        branchIndex,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        fontSize: 0,
      })
      childParentId = contentId
      childDepth = depth + 2
    }

    for (const child of heading.children) {
      emit(child, childParentId, childDepth, branchIndex)
    }
  }

  for (let i = 0; i < tree.length; i += 1) {
    emit(tree[i], MINDMAP_ROOT_ID, 1, i)
  }

  return { nodes, headingCount }
}

function assignTextMetrics(nodes: MindmapNodeBlock[], options: MindmapBuildOptions): void {
  const lineWidthCache = new Map<string, number>()
  const wrappedTextCache = new Map<string, string>()
  const measureLineWidth = (line: string, fontSize: number): number => {
    const key = `${fontSize}::${line}`
    const cached = lineWidthCache.get(key)
    if (cached != null) return cached
    const measured = mindmapLineWidthBlock(line, fontSize)
    lineWidthCache.set(key, measured)
    return measured
  }
  const wrapText = (text: string, maxWidthPx: number, fontSize: number, preserveNbsp: boolean): string => {
    const key = `${fontSize}::${maxWidthPx}::${preserveNbsp ? '1' : '0'}::${text}`
    const cached = wrappedTextCache.get(key)
    if (cached != null) return cached
    const wrapped = wrapMindmapTextBlock(text, maxWidthPx, fontSize, preserveNbsp)
    wrappedTextCache.set(key, wrapped)
    return wrapped
  }

  for (const node of nodes) {
    const fontSize = fontSizeForDepth(node.depth, options.fontScale)
    const horizontalPadding = node.kind === 'content' ? 18 : 14
    const verticalPadding = node.kind === 'content' ? 20 : 10
    const effectiveMaxWidth = options.maxWrapWidth >= WRAP_WIDTH_MAX
      ? Number.POSITIVE_INFINITY
      : Math.max(options.maxWrapWidth, 100)
    const normalizedText = node.text.replace(/\r/g, '').trim()
    const sourceLines = normalizedText ? normalizedText.split('\n') : ['']
    const sourceMaxLineWidth = sourceLines.reduce(
      (max, line) => Math.max(max, measureLineWidth(line, fontSize)),
      0,
    )
    const shouldWrap = Number.isFinite(effectiveMaxWidth) && sourceMaxLineWidth > effectiveMaxWidth
    // Use pre-wrapped text only for height/line-count estimation; the actual node.text
    // stays as the original (unwrapped) content so Excalidraw can reflow it naturally
    // inside the fixed-width container, matching how text renders in a markdown document.
    const measuredText = shouldWrap
      ? wrapText(normalizedText, effectiveMaxWidth, fontSize, node.kind === 'content')
      : normalizedText
    const lines = measuredText ? measuredText.split('\n') : ['']
    const measuredMaxLineWidth = shouldWrap
      ? lines.reduce(
        (max, line) => Math.max(max, measureLineWidth(line, fontSize)),
        0,
      )
      : sourceMaxLineWidth
    const widthCap = Number.isFinite(effectiveMaxWidth)
      ? effectiveMaxWidth + horizontalPadding * 2
      : Number.POSITIVE_INFINITY

    let width = Math.round(measuredMaxLineWidth + horizontalPadding * 2)
    width = Math.max(width, node.kind === 'root' ? 220 : 140)
    if (Number.isFinite(widthCap)) width = Math.min(width, Math.round(widthCap))

    const baseHeight = Math.round(lines.length * Math.max(fontSize * 1.42, 20) + verticalPadding * 2)
    const height = node.kind === 'content'
      ? Math.max(baseHeight, 54)
      : clamp(baseHeight, 54, 2400)

    node.fontSize = fontSize
    node.text = measuredText       // pre-wrapped for correct initial display in Excalidraw
    node.originalText = normalizedText  // raw text so Excalidraw re-wraps naturally on resize
    node.width = width
    node.height = height
  }

  const root = nodes.find(node => node.id === MINDMAP_ROOT_ID)
  if (root) {
    root.x = -root.width / 2
    root.y = -root.height / 2
  }
}

/** Every box of a note's map, with its size; the root stands in the middle, the others are not placed yet. */
export function mindmapNodesBlock(markdown: string, sourcePath: string, options: MindmapBuildOptions): { nodes: MindmapNodeBlock[]; headingCount: number } {
  const rows = parseHeadingRows(markdown, clamp(options.maxDepth, 1, 6))
  const graph = createGraphNodes(buildHeadingTree(rows), sourcePath, options)
  assignTextMetrics(graph.nodes, options)
  return graph
}
