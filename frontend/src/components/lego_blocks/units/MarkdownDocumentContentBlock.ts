import { isValidElement, type ReactNode } from 'react'

const MARKDOWN_BLANK_LINE_MARKER = 'LTM-BLANK-LINE-MARKER-V2'
const LEGACY_MARKDOWN_BLANK_LINE_MARKERS = new Set([
  'LTM-PRESERVE-BLANK-LINE-MARKER',
  '__LTM_PRESERVE_BLANK_LINE__',
  'LTM_PRESERVE_BLANK_LINE',
  'LTM PRESERVE BLANK LINE',
])


export interface MarkdownMeta {
  lines: number | null
  words: number | null
  headings: number | null
  size: string
  createdAt: string | null
  updatedAt: string | null
}

export function isBlankLineMarkerText(text: string): boolean {
  const trimmed = text.trim()
  if (!trimmed) return false
  if (trimmed === MARKDOWN_BLANK_LINE_MARKER) return true
  if (LEGACY_MARKDOWN_BLANK_LINE_MARKERS.has(trimmed)) return true
  const normalized = trimmed
    .replace(/[_*\-`]+/g, '')
    .replace(/\s+/g, '')
    .toUpperCase()
  return normalized === 'LTMPRESERVEBLANKLINE' || normalized === 'LTMBLANKLINEMARKERV2'
}

export function extractTextFromNode(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(extractTextFromNode).join('')
  if (isValidElement(node)) return extractTextFromNode(node.props.children as ReactNode)
  return ''
}

export function preserveExtraBlankLinesInMarkdown(content: string): string {
  const normalized = content
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => (isBlankLineMarkerText(line) ? '' : line))
    .join('\n')
  const lines = normalized.split('\n')
  const output: string[] = []
  let inFence = false

  const isFenceLine = (line: string): boolean => {
    const trimmed = line.trimStart()
    return trimmed.startsWith('```') || trimmed.startsWith('~~~')
  }

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    if (isFenceLine(line)) {
      inFence = !inFence
      output.push(line)
      continue
    }

    if (!inFence && line === '') {
      let runEnd = index
      while (runEnd < lines.length && lines[runEnd] === '') runEnd += 1
      const runLength = runEnd - index

      if (runLength <= 2) {
        for (let i = 0; i < runLength; i += 1) output.push('')
      } else {
        // A marker at column 0 ends any open list, so indented text after the
        // gap (still part of the item in plain markdown) turned into a code
        // block. Inside a list, indent the marker to stay in the item.
        const indent = markerIndentInList(lines, index, runEnd)
        output.push('', '')
        for (let i = 0; i < runLength - 2; i += 1) {
          output.push(`${indent}${MARKDOWN_BLANK_LINE_MARKER}`, '')
        }
      }

      index = runEnd - 1
      continue
    }

    output.push(line)
  }

  return output.join('\n')
}

const LIST_ITEM_LINE = /^\s*(?:[-*+]|\d+[.)])(?:\s|$)/
const leadingSpaces = (line: string): number => line.length - line.trimStart().length

/** Indent for blank-line markers in the run `[start, end)`: none outside a
 *  list; inside one, the shallower of the lines around the gap, so the marker
 *  joins the item the following text belongs to. */
function markerIndentInList(lines: string[], start: number, end: number): string {
  const next = lines.slice(end).find(line => line.trim() !== '')
  if (next === undefined || leadingSpaces(next) === 0) return ''
  let prevIndex = start - 1
  while (prevIndex >= 0 && lines[prevIndex].trim() === '') prevIndex -= 1
  if (prevIndex < 0) return ''
  // The block the gap sits in starts at the nearest unindented line above it.
  let rootIndex = prevIndex
  while (rootIndex > 0 && (lines[rootIndex].trim() === '' || leadingSpaces(lines[rootIndex]) > 0)) rootIndex -= 1
  if (!LIST_ITEM_LINE.test(lines[rootIndex])) return ''
  return ' '.repeat(Math.min(leadingSpaces(lines[prevIndex]), leadingSpaces(next)))
}

type HastNodeBlock = { type: string; tagName?: string; value?: string; properties?: Record<string, unknown>; children?: HastNodeBlock[] }
const BLOCK_TAGS = new Set(['p', 'ul', 'ol', 'pre', 'blockquote', 'table', 'div', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'])
const isBlockNode = (node: HastNodeBlock | undefined) => node?.type === 'element' && BLOCK_TAGS.has(node.tagName ?? '')
/** Containers whose only text children are the "\n" between their rows/items. */
const STRUCTURAL_TAGS = new Set(['ul', 'ol', 'table', 'thead', 'tbody', 'tfoot', 'tr'])
const isWhitespaceText = (node: HastNodeBlock) => node.type === 'text' && !(node.value ?? '').trim()

/** Rehype plugin: drop whitespace-only text that only separates block children
 *  of a list item or quote. Invisible normally, but with "preserve newlines"
 *  (`white-space: pre-wrap` on `li`) the "\n" before a loose item's `<p>` put
 *  the bullet on a line of its own, text below. Inline soft breaks (between
 *  two inline nodes) are left alone. The "\n" between the items of a list
 *  (or rows of a table) goes too: a nested list inherits `pre-wrap` from its
 *  parent item, so each one drew an empty line between bullets. */
export function rehypeTrimBlockWhitespaceBlock() {
  const visit = (node: HastNodeBlock) => {
    if (!node.children) return
    if (node.type === 'element' && STRUCTURAL_TAGS.has(node.tagName ?? '')) {
      node.children = node.children.filter(child => !isWhitespaceText(child))
    } else if (node.type === 'element' && (node.tagName === 'li' || node.tagName === 'blockquote')) {
      const kids = node.children
      node.children = kids.filter((child, i) => !(
        isWhitespaceText(child)
        && (isBlockNode(kids[i - 1]) || isBlockNode(kids[i + 1]))
      ))
    }
    node.children.forEach(visit)
  }
  return (tree: HastNodeBlock) => visit(tree)
}

/** Rehype plugin: a task's box is called by the task's own words. Without them a screen reader says only "tick box". */
export function rehypeNameTaskBoxesBlock() {
  const wordsOf = (node: HastNodeBlock): string => (node.type === 'text' ? node.value ?? '' : node.tagName === 'ul' || node.tagName === 'ol' ? '' : (node.children ?? []).map(wordsOf).join(''))
  const visit = (node: HastNodeBlock) => {
    if (node.tagName === 'li') {
      const inside = (node.children ?? []).flatMap(child => (child.tagName === 'p' ? child.children ?? [] : [child]))
      const box = inside.find(child => child.tagName === 'input')
      if (box) box.properties = { ...box.properties, ariaLabel: wordsOf(node).replace(/\s+/g, ' ').trim() || 'Task' }
    }
    node.children?.forEach(visit)
  }
  return (tree: HastNodeBlock) => visit(tree)
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function formatUnixTimestampForMeta(timestampSeconds: number | null): string | null {
  if (typeof timestampSeconds !== 'number' || !Number.isFinite(timestampSeconds) || timestampSeconds <= 0) return null
  const date = new Date(timestampSeconds * 1000)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleString()
}

export function scheduleDeferredWork(callback: () => void): () => void {
  if (typeof window !== 'undefined' && typeof (window as any).requestIdleCallback === 'function') {
    const idleId = (window as any).requestIdleCallback(() => callback(), { timeout: 240 })
    return () => (window as any).cancelIdleCallback?.(idleId)
  }

  const timeoutId = window.setTimeout(callback, 32)
  return () => window.clearTimeout(timeoutId)
}

export function yieldToNextFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      resolve()
      return
    }
    window.requestAnimationFrame(() => resolve())
  })
}
