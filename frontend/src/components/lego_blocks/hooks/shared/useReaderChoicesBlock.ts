import { useCallback, useState } from 'react'
import { readPdfMarkStyleBlock, writePdfMarkStyleBlock, type PdfMarkStyleBlock } from '@/services/lego_blocks/units/pdfMarkStyleBlock'
import { readPdfPaperThemeBlock, writePdfPaperThemeBlock, type PdfPaperThemeBlock } from '@/services/lego_blocks/units/pdfPaperThemeBlock'

/* What the reader chose once for every book, PDF or EPUB, kept on this device. */

/** What the Apple Pencil does, and the colours it does it in. */
export function useReaderMarkStyleBlock(): [PdfMarkStyleBlock, (next: PdfMarkStyleBlock) => void] {
  const [style, setStyle] = useState<PdfMarkStyleBlock>(readPdfMarkStyleBlock)
  const choose = useCallback((next: PdfMarkStyleBlock) => {
    setStyle(next)
    writePdfMarkStyleBlock(next)
  }, [])
  return [style, choose]
}

/** The tone of the paper. */
export function useReaderPaperBlock(): [PdfPaperThemeBlock, (next: PdfPaperThemeBlock) => void] {
  const [paper, setPaper] = useState<PdfPaperThemeBlock>(readPdfPaperThemeBlock)
  const choose = useCallback((next: PdfPaperThemeBlock) => {
    setPaper(next)
    writePdfPaperThemeBlock(next)
  }, [])
  return [paper, choose]
}
