import type { PdfTextItemBlock, PdfTextPagesBlock } from '@/components/kit/DocumentKit'

// A paper's PDF, cut into its questions. It goes by what is printed: a number at the left edge
// that is the next one, and marks in brackets. What it cannot tell it leaves for the person, who
// sees every question before it is kept.

export interface FoundQuestion { number: number; text: string; marks: number | null; page: number }

interface Line { x: number; text: string }

/** Pieces of text that sit on one line, joined where there is no gap between them. */
export function linesOf(items: PdfTextItemBlock[]): Line[] {
  const rows: PdfTextItemBlock[][] = []
  for (const item of [...items].filter(entry => entry.text.trim()).sort((a, b) => a.y + a.height - (b.y + b.height) || a.x - b.x)) {
    const row = rows[rows.length - 1]
    const first = row?.[0]
    // Half a line apart is still the same line: a raised power, a lowered index.
    if (first && Math.abs(first.y + first.height - (item.y + item.height)) < Math.max(first.height, item.height) * 0.5) row.push(item)
    else rows.push([item])
  }
  return rows.map((row) => {
    const across = row.sort((a, b) => a.x - b.x)
    let text = ''
    let end = across[0].x
    for (const item of across) {
      text += (text && item.x - end > item.height * 0.18 ? ' ' : '') + item.text
      end = item.x + item.width
    }
    return { x: across[0].x, text: text.replace(/\s+/g, ' ').trim() }
  })
}

const START = /^(?:(?:question|q)\s*\.?\s*(\d{1,2})\b[.:)]?|(\d{1,2})\s*[.)])\s*(.*)$/i
const MARKS = /\[\s*(\d{1,3})(?:\s*(?:marks?|points?|pts))?\s*\]|\(\s*(\d{1,3})\s*(?:marks?|points?|pts)\s*\)/gi
const TOTAL = /\[?\(?\s*total\b[^\d]{0,20}(\d{1,3})/i
const FURNITURE = /^(?:page\s*)?\d{1,3}(?:\s*(?:of|\/)\s*\d{1,3})?$|^(?:please )?turn over\b|^end of (?:paper|questions|exam)/i

export function splitPaper({ pages }: Pick<PdfTextPagesBlock, 'pages'>): FoundQuestion[] {
  const found: Array<FoundQuestion & { parts: number[]; total: number | null }> = []
  const lines = pages.flatMap((page, at) => linesOf(page.items).map(line => ({ ...line, page: at + 1 })))
  // Questions begin at the left edge; "2." inside a sentence that wrapped does so too, but is not the next number.
  const starts = lines.filter(line => START.test(line.text)).map(line => line.x)
  const edge = starts.length ? Math.min(...starts) + 24 : 0
  for (const line of lines) {
    if (FURNITURE.test(line.text)) continue
    const match = line.x <= edge ? START.exec(line.text) : null
    const number = match ? Number(match[1] ?? match[2]) : null
    const last = found[found.length - 1]
    let text = line.text
    if (match && number === (last ? last.number + 1 : 1)) {
      found.push({ number, text: '', marks: null, page: line.page, parts: [], total: null })
      text = match[3]
    }
    const question = found[found.length - 1]
    if (!question) continue
    const total = TOTAL.exec(text)
    if (total) { question.total = Number(total[1]); continue }
    text = text.replace(MARKS, (_, square?: string, round?: string) => { question.parts.push(Number(square ?? round)); return '' }).trim()
    if (text) question.text += (question.text ? '\n' : '') + text
  }
  return found.map(({ parts, total, ...question }) => ({ ...question, marks: total ?? (parts.length ? parts.reduce((sum, part) => sum + part, 0) : null) }))
}

/** The year in a file's name: "linear-algebra-2019.pdf", "LA_Jan2019 (2).pdf". The last one, when there are several. */
export function yearIn(name: string): number | null {
  const years = name.match(/(?<!\d)(?:19|20)\d{2}(?!\d)/g)
  return years ? Number(years[years.length - 1]) : null
}
