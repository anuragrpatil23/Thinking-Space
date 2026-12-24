import { timeAgoBlock } from './timeAgoBlock'

/** Whether the shelf of AI Textbooks would show anything: a textbook, or the drawings of models and methods that stand beside them. */
export function hasTextbookShelfBlock(markdownPaths: readonly string[]): boolean {
  return markdownPaths.some(path => {
    const from = `/${path}`
    return (from.includes('/AI-Textbooks/') && from.endsWith('-textbook.md'))
      || from.includes('/model-diagrams/') || from.includes('/method-diagrams/') || from.endsWith('/_map.md')
  })
}

/** "Page 15 · 3 h ago", "42% · 3 h ago". */
export function lastReadWhereBlock({ page, fraction, at }: { page?: number; fraction?: number; at: number }, now?: number): string {
  const place = page !== undefined ? `Page ${page}` : fraction !== undefined ? `${Math.round(fraction * 100)}%` : ''
  return [place, timeAgoBlock(at, now)].filter(Boolean).join(' \u00B7 ')
}
