import { useEffect, useRef } from 'react'
import { TextLayer, type PDFDocumentProxy } from 'pdfjs-dist'
import { attachPdfTextLayerSelectionBlock } from '@/components/lego_blocks/units/pdfTextLayerSelectionBlock'

/* The selectable text over a PDF page, built once per page and rescaled by a
   CSS variable thereafter.

   The text layer is built exactly once per page. pdf.js emits span positions as
   `calc(var(--total-scale-factor) * Npx)`, so setting that variable on the
   container rescales every span in CSS with no JS and no rebuild. Building it
   against a scale-1 viewport makes the convention self-consistent: at scale 1
   "scaled px" and "unscaled px" are the same number, so the variable is the
   only scaling applied. */
export function usePdfTextLayerBlock({ doc, pageNumber, enabled }: {
  doc: PDFDocumentProxy
  pageNumber: number
  enabled: boolean
}) {
  const textHostRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const host = textHostRef.current
    if (!host || !enabled) return

    let cancelled = false
    let layer: { cancel: () => void } | null = null
    let detachSelection: (() => void) | null = null

    void (async () => {
      try {
        const page = await doc.getPage(pageNumber)
        if (cancelled) return

        const textLayer = new TextLayer({
          textContentSource: await page.getTextContent(),
          container: host,
          viewport: page.getViewport({ scale: 1 }),
        })
        if (cancelled) return

        layer = textLayer
        await textLayer.render()
        if (cancelled) return

        /* `TextLayer` renders the spans; it does not make a mouse drag select
           them. That half lived in pdf.js's viewer, and is reproduced here. */
        detachSelection = attachPdfTextLayerSelectionBlock(host)
      } catch {
        /* Selection is a convenience; a page whose text layer fails is still
           readable, so this stays silent. */
      }
    })()

    return () => {
      cancelled = true
      layer?.cancel()
      detachSelection?.()
      host.replaceChildren()
    }
  }, [doc, pageNumber, enabled])

  return textHostRef
}
