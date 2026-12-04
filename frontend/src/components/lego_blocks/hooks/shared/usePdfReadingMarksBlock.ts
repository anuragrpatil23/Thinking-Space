import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import {
  mintReadingMarkIdOrch,
  openPdfReadingMarksOrch,
  pdfDraftsFromReadingMarksOrch,
  type LiveReadingMarkBlock,
  type PdfReadingMarksHandleOrch,
  type ReadingMarkBlock,
} from '@/services/orchestrators/pdfReadingMarksOrch'
import type { ReadingMarkSourceBlock } from '@/services/orchestrators/readingMarksOrch'
import type { PdfAnnotationDraftBlock } from '@/services/lego_blocks/units/pdfAnnotationGeometryBlock'

/* The marks of the open PDF, from the reading-mark store.

   This replaced `usePdfAnnotationsBlock`, which wrote every mark into the PDF
   itself. That made a highlight cost a rewrite and an iCloud upload of the
   whole book, lost one device's marks whenever two annotated the same file,
   and — because a saved mark became part of the page image — left nothing on
   screen to tap. Marks now live in `reading/highlights/` and the page draws
   them from there (docs/contracts/HIGHLIGHTS.md). */

const EMPTY_LIVE_BLOCK: readonly LiveReadingMarkBlock[] = []

export interface PdfReadingMarksStateBlock {
  marks: readonly LiveReadingMarkBlock[]
  /** The same marks in the shape the page overlay draws. */
  annotations: readonly PdfAnnotationDraftBlock[]
  addMark: (mark: ReadingMarkBlock) => string | null
  updateMark: (id: string, patch: Partial<ReadingMarkBlock>) => void
  removeMark: (id: string) => void
  /** Takes back the newest mark made in this sitting. */
  undoLastMark: () => void
  canUndo: boolean
  saveState: 'idle' | 'pending' | 'saved' | 'failed'
  /** The marks as they are this instant, not as of the last render. For work
   *  that makes several changes between renders, such as an eraser pass. */
  readMarks: () => readonly LiveReadingMarkBlock[]
  /** The document these marks belong to, once its store is open. */
  source: ReadingMarkSourceBlock | null
  /** Await before rastering a page — see pdfMarkImportOrch. */
  beforePageRender: (pageNumber: number) => Promise<void>
}

export function usePdfReadingMarksBlock(params: {
  doc: PDFDocumentProxy | null
  path: string
  enabled: boolean
  fileSizeBytes: number
}): PdfReadingMarksStateBlock {
  const { doc, path, enabled, fileSizeBytes } = params
  const [handle, setHandle] = useState<PdfReadingMarksHandleOrch | null>(null)
  const handleRef = useRef<PdfReadingMarksHandleOrch | null>(null)
  const [madeHere, setMadeHere] = useState<readonly string[]>([])

  useEffect(() => {
    if (!doc || !enabled) return
    const opened = openPdfReadingMarksOrch({ doc, path, fileSizeBytes })
    handleRef.current = opened
    setHandle(opened)
    setMadeHere([])
    void opened.session.ready.then(() => opened.importer.sweep())
    return () => {
      opened.close()
      if (handleRef.current === opened) handleRef.current = null
      setHandle((current) => (current === opened ? null : current))
    }
    /* `fileSizeBytes` is read once per document: it only stamps the import. */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, enabled, path])

  const session = handle?.session ?? null
  const subscribe = useCallback((listener: () => void) =>
    session ? session.subscribe(listener) : () => {}, [session])
  const marks = useSyncExternalStore(subscribe, () => session?.getLive() ?? EMPTY_LIVE_BLOCK)
  const saveState = useSyncExternalStore(subscribe, () => session?.getStatus() ?? 'idle')

  const annotations = useMemo(() => pdfDraftsFromReadingMarksOrch(marks), [marks])

  const addMark = useCallback((mark: ReadingMarkBlock): string | null => {
    const current = handleRef.current
    if (!current) return null
    const id = mintReadingMarkIdOrch()
    current.session.put(id, mark)
    setMadeHere((previous) => [...previous, id])
    return id
  }, [])

  const updateMark = useCallback((id: string, patch: Partial<ReadingMarkBlock>) => {
    const current = handleRef.current
    const existing = current?.session.get(id)
    if (!current || !existing || existing.del !== 0) return
    current.session.put(id, { ...existing, ...patch })
  }, [])

  const removeMark = useCallback((id: string) => {
    handleRef.current?.session.remove(id)
    setMadeHere((previous) => previous.filter((made) => made !== id))
  }, [])

  const undoLastMark = useCallback(() => {
    setMadeHere((previous) => {
      const last = previous[previous.length - 1]
      if (last === undefined) return previous
      handleRef.current?.session.remove(last)
      return previous.slice(0, -1)
    })
  }, [])

  const readMarks = useCallback(() => handleRef.current?.session.getLive() ?? EMPTY_LIVE_BLOCK, [])

  const beforePageRender = useCallback((pageNumber: number): Promise<void> =>
    handleRef.current?.importer.ensurePage(pageNumber) ?? Promise.resolve(), [])

  return {
    marks,
    annotations,
    addMark,
    updateMark,
    removeMark,
    undoLastMark,
    canUndo: madeHere.length > 0,
    saveState,
    readMarks,
    source: session?.source ?? null,
    beforePageRender,
  }
}
