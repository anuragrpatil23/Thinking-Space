import { describe, expect, it } from 'vitest'
import exampleFiles from '@/personal_extension/example-tabs/example-past-papers/exampleFilesBlock'
import { linesOf, splitPaper } from '@/personal_extension/example-tabs/example-past-papers/splitPaperBlock'
import { readPdfTextPositionsBlock, type PdfJsLikeBlock } from '@/services/lego_blocks/units/pdfTextPositionsBlock'

// The Past papers example makes its own PDFs. Read here by the real reader, which a tab's own
// tests may not reach.

const files = exampleFiles('2026-12-22')
const questions = files.flatMap(file => ('columns' in file ? file.rows.map(row => Object.fromEntries(file.columns.map((name, cell) => [name, row[cell]])) as { paper: string; number: number; marks: number; page: number; lecture_page: number }) : []))
const read = async (path: string) => {
  const file = files.find(entry => entry.path === path)
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs') as unknown as PdfJsLikeBlock
  return readPdfTextPositionsBlock(pdfjs, (file as { bytes: Uint8Array }).bytes.slice())
}

describe('the made-up papers', () => {
  it('are real PDFs that the tab cuts into the very same questions, on the same pages', async () => {
    for (const year of [2017, 2023, 2026]) {
      const found = splitPaper(await read(`files/Linear algebra ${year}.pdf`))
      expect(found.map(({ number, marks, page }) => ({ number, marks, page }))).toEqual(questions.filter(question => question.paper === String(year)).map(({ number, marks, page }) => ({ number, marks, page })))
      expect(found[3].text).toContain('(a) Find the eigenvalues of A.')
      expect(found[3].text).not.toContain('[4]')
    }
  })
  it('point to a page of the lectures that is there', async () => {
    const { pages } = await read('files/Lectures.pdf')
    expect(questions.every(question => (question.lecture_page ?? 0) >= 1 && (question.lecture_page ?? 0) <= pages.length)).toBe(true)
    expect(linesOf(pages[7].items)[0].text).toBe('Diagonalisation')
  })
})
