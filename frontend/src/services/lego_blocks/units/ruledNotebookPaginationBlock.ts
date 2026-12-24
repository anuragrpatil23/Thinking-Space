import { assignOutlineLabelsBlock } from '@/services/lego_blocks/units/outlineCounterBlock'

export type RuledNotebookBlockKind =
  | 'heading'
  | 'paragraph'
  | 'list'
  | 'quote'
  | 'code'
  | 'hr'
  | 'blank'

export interface RuledNotebookBlock {
  source: string
  kind: RuledNotebookBlockKind
}

export interface RuledNotebookPageBlock {
  index: number
  source: string
  blocks: RuledNotebookBlock[]
}

function classifyBlockKind(source: string): RuledNotebookBlockKind {
  const trimmed = source.trim()
  if (!trimmed) return 'blank'
  if (/^#{1,6}\s+/.test(trimmed)) return 'heading'
  if (/^(?:[-*+]|\d+\.)\s+/m.test(trimmed)) return 'list'
  if (/^>\s?/m.test(trimmed)) return 'quote'
  if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) return 'code'
  if (/^[-*_]{3,}$/.test(trimmed)) return 'hr'
  return 'paragraph'
}

export function splitMarkdownIntoBlocksBlock(markdown: string): RuledNotebookBlock[] {
  const normalized = markdown.replace(/\r\n/g, '\n').trim()
  if (!normalized) return []

  const lines = normalized.split('\n')
  const blocks: RuledNotebookBlock[] = []
  let buffer: string[] = []
  let inFence = false
  let fenceMarker: string | null = null

  const flush = () => {
    if (buffer.length === 0) return
    const source = buffer.join('\n')
    if (source.trim()) {
      blocks.push({ source, kind: classifyBlockKind(source) })
    }
    buffer = []
  }

  for (const rawLine of lines) {
    const trimmed = rawLine.trim()

    if (inFence) {
      buffer.push(rawLine)
      if (fenceMarker && trimmed.startsWith(fenceMarker)) {
        inFence = false
        fenceMarker = null
        flush()
      }
      continue
    }

    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      flush()
      inFence = true
      fenceMarker = trimmed.slice(0, 3)
      buffer.push(rawLine)
      continue
    }

    if (!trimmed) {
      flush()
      continue
    }

    // Headings are always their own block
    if (/^#{1,6}\s+/.test(trimmed)) {
      flush()
      buffer.push(rawLine)
      flush()
      continue
    }

    buffer.push(rawLine)
  }
  flush()

  return blocks
}

export function paginateBlocksByHeightBlock(
  blocks: RuledNotebookBlock[],
  heights: number[],
  pageBudgetPx: number,
): RuledNotebookPageBlock[] {
  if (blocks.length === 0 || pageBudgetPx <= 0) {
    return [{ index: 0, source: '', blocks: [] }]
  }

  const pages: RuledNotebookPageBlock[] = []
  let currentBlocks: RuledNotebookBlock[] = []
  let currentHeight = 0

  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i]
    const height = heights[i] ?? 0
    if (currentBlocks.length > 0 && currentHeight + height > pageBudgetPx) {
      pages.push({
        index: pages.length,
        source: currentBlocks.map((b) => b.source).join('\n\n'),
        blocks: currentBlocks,
      })
      currentBlocks = []
      currentHeight = 0
    }
    currentBlocks.push(block)
    currentHeight += height
  }

  if (currentBlocks.length > 0) {
    pages.push({
      index: pages.length,
      source: currentBlocks.map((b) => b.source).join('\n\n'),
      blocks: currentBlocks,
    })
  }

  if (pages.length === 0) {
    pages.push({ index: 0, source: '', blocks: [] })
  }

  return pages
}

export interface RuledNotebookContentsItemBlock {
  id: string
  title: string
  level: number
  pageIndex: number
  /** Its number in the outline. */
  label: string
}

/** The headings, and the page each one is on. */
export function ruledNotebookContentsBlock(pages: RuledNotebookPageBlock[]): RuledNotebookContentsItemBlock[] {
  const items = pages.flatMap((page, pageIndex) => page.blocks.flatMap((block, at) => {
    const match = block.kind === 'heading' ? block.source.match(/^\s*(#{1,6})\s+(.+?)\s*#*\s*$/m) : null
    const title = match?.[2].trim()
    if (!match || !title) return []
    const level = match[1].length
    return [{ id: `${pageIndex}-${at}-${level}-${title.toLowerCase()}`, title, level, pageIndex }]
  }))
  const labels = assignOutlineLabelsBlock(items.map((item) => item.level))
  return items.map((item, at) => ({ ...item, label: labels[at] }))
}

/** Page 1 (index 0) is the cover, a right page. */
export function ruledNotebookSideBlock(pageIndex: number): 'right' | 'left' {
  return pageIndex % 2 === 0 ? 'right' : 'left'
}

/** Forward from a right page and back from a left one turn the same sheet over
 *  its spine. Any other step slides to the next sheet. */
export function ruledNotebookTurnBlock(from: number, direction: 'forward' | 'backward'): 'page-over' | 'page-slide' {
  return (direction === 'forward') === (ruledNotebookSideBlock(from) === 'right') ? 'page-over' : 'page-slide'
}
