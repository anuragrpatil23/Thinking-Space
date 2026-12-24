import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { useFileChangedElsewhereBlock } from '@/components/lego_blocks/hooks/shared/useFileChangedElsewhereBlock'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { configurePdfWorkerBlock } from '@/services/lego_blocks/integrations/pdfWorkerBlock'
import { sameBytesBlock } from '@/services/lego_blocks/units/sameBytesBlock'
import { readerProblemTextBlock } from '@/services/lego_blocks/units/readerProblemTextBlock'
import { readPdfDocumentOrch } from '@/services/orchestrators/pdfDocumentsOrch'

const LARGE_PDF_BYTES_THRESHOLD_BLOCK = 24 * 1024 * 1024

/* A PDF from its file to an open document: read the bytes, hand them to
   react-pdf's <Document>, keep what it opened. */
export function usePdfFileBlock(path: string): {
  loading: boolean
  /** What to tell the reader when it does not open; null while all is well. */
  error: string | null
  sizeBytes: number
  /** The label of the saved password that opened it. */
  unlockedWith: string | null
  /** A file so large that the desktop app hands pdf.js the only copy. */
  large: boolean
  /** For <Document>. `openKey` changes when it has to start again. */
  file: { data: Uint8Array } | null
  openKey: string
  /** How often the file was replaced while it was open. */
  version: number
  doc: PDFDocumentProxy | null
  onOpened: (doc: PDFDocumentProxy) => void
  onOpenFailed: (error: unknown) => void
} {
  const [bytes, setBytes] = useState<Uint8Array | null>(null)
  const [sizeBytes, setSizeBytes] = useState(0)
  const [unlockedWith, setUnlockedWith] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [version, setVersion] = useState(0)
  /* The latest reading: one that comes back after another began says nothing. */
  const readingRef = useRef(0)
  const bytesRef = useRef(bytes)
  bytesRef.current = bytes
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)

  useEffect(() => {
    let cancelled = false
    readingRef.current += 1
    setLoading(true)
    setError(null)
    setBytes(null)
    setSizeBytes(0)
    setAttempt(0)
    setDoc(null)
    void readPdfDocumentOrch(path)
      .then((read) => {
        if (cancelled) return
        setBytes(read.bytes)
        setSizeBytes(read.size)
        setUnlockedWith(read.unlockedWith && read.unlockedWith !== 'none' ? read.unlockedWith.label : null)
      })
      .catch((err) => {
        if (!cancelled) setError(readerProblemTextBlock(err, 'pdf'))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [path])

  /* Something else wrote the file. What is open stays until the new one is read. */
  useFileChangedElsewhereBlock(path, () => {
    const reading = readingRef.current += 1
    void readPdfDocumentOrch(path).then((read) => {
      if (reading !== readingRef.current || (bytesRef.current && sameBytesBlock(bytesRef.current, read.bytes))) return
      setBytes(read.bytes)
      setSizeBytes(read.size)
      setUnlockedWith(read.unlockedWith && read.unlockedWith !== 'none' ? read.unlockedWith.label : null)
      setError(null)
      setLoading(false)
      setAttempt(0)
      setDoc(null)
      setVersion((prev) => prev + 1)
    }).catch(() => undefined)
  })

  /* pdf.js takes the buffer over when it sends it to its worker, so each
     attempt gets a fresh copy. Not for a very large file in the desktop app,
     where the second copy is a memory spike that can crash it. */
  const file = useMemo(() => {
    if (!bytes) return null
    const only = isElectron() && bytes.byteLength >= LARGE_PDF_BYTES_THRESHOLD_BLOCK
    return { data: only ? bytes : bytes.slice() }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new attempt needs a new copy
  }, [attempt, bytes])

  const onOpenFailed = useCallback((problem: unknown) => {
    const message = problem instanceof Error ? problem.message : ''
    const versionMismatch = message.includes('API version')
      && message.includes('Worker version')
      && message.includes('does not match')
    if (versionMismatch && attempt < 1) {
      configurePdfWorkerBlock(true)
      setAttempt((prev) => prev + 1)
      return
    }
    setError(readerProblemTextBlock(problem, 'pdf'))
  }, [attempt])

  return {
    loading,
    error,
    sizeBytes,
    unlockedWith,
    large: isElectron() && sizeBytes >= LARGE_PDF_BYTES_THRESHOLD_BLOCK,
    file,
    openKey: `${path}:${version}:${attempt}`,
    version,
    doc,
    onOpened: setDoc,
    onOpenFailed,
  }
}
