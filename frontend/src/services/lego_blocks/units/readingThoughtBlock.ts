// The note a highlight becomes when the reader decides it is worth thinking
// about. Pure text: what the note says and what it is called.
//
// The link back to the highlight lives on the note (`highlight:` in its
// frontmatter), never on the mark — docs/contracts/HIGHLIGHTS.md. One place to
// keep it means it cannot disagree with itself, and making a thought never
// rewrites the mark file.

import type { ReadingMarkBlock, ReadingMarkSourceBlock } from '@/services/lego_blocks/units/readingMarkBlock'

export const READING_THOUGHT_FOLDER_BLOCK = 'thoughts'

function whereBlock(mark: ReadingMarkBlock): string {
  if (mark.where) return mark.where
  if (typeof mark.loc.page === 'number') return `page ${mark.loc.page}`
  return ''
}

/** A few words of the quote, as a title. */
export function readingThoughtTitleBlock(mark: ReadingMarkBlock, source: ReadingMarkSourceBlock): string {
  const words = (mark.quote || mark.note || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)
  if (words.length === 0) return `Note on ${source.title || 'a reading'}`
  const title = words.slice(0, 8).join(' ').replace(/[.,;:!?"'“”‘’()[\]]+$/g, '')
  return words.length > 8 ? `${title}…` : title
}

export function readingThoughtFilenameBlock(mark: ReadingMarkBlock, now: Date, attempt = 0): string {
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const slug = (mark.quote || mark.note || 'highlight')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .split('-')
    .slice(0, 5)
    .join('-') || 'highlight'
  return `${day}-${slug}${attempt > 0 ? `-${attempt + 1}` : ''}.md`
}

/** The note's text: the passage as a quotation, where it is from as a link,
 *  the reader's note if there was one, and room to write. */
export function readingThoughtBodyBlock(mark: ReadingMarkBlock, source: ReadingMarkSourceBlock): string {
  const lines: string[] = []
  if (mark.quote) {
    for (const line of mark.quote.split('\n')) lines.push(`> ${line}`)
    lines.push('')
  }
  const where = whereBlock(mark)
  const link = source.path ? `[[${source.path}|${source.title || source.path}]]` : (source.title || 'Unknown source')
  lines.push(`— ${link}${where ? `, ${where}` : ''}`)
  lines.push('')
  if (mark.note) {
    lines.push(mark.note)
    lines.push('')
  }
  return lines.join('\n')
}
