// @vitest-environment jsdom
import { render, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import PdfPageCanvasBlock from '@/components/lego_blocks/units/PdfPageCanvasBlock'

// The real library needs a browser's DOMMatrix; the page only takes two names from it.
vi.mock('pdfjs-dist', () => ({ AnnotationMode: { ENABLE_STORAGE: 3 }, TextLayer: class { render() { return Promise.resolve() } cancel() {} } }))

// A page that leaves the viewer's retained window unmounts, and must tell pdf.js it may drop the page's decoded
// images: a scanned book otherwise held every page it had passed (2.4 GB over 250 pages, 2026-12-18).

function fakeDoc() {
  const cleanup = vi.fn(() => true)
  const page = { cleanup, getViewport: () => ({ width: 100, height: 140 }), render: () => ({ promise: Promise.resolve(), cancel() {} }), getTextContent: async () => ({ items: [] }), getAnnotations: async () => [] }
  return { cleanup, doc: { getPage: vi.fn(async () => page) } as never }
}

const show = (doc: never, deferRaster = true) => (
  <PdfPageCanvasBlock doc={doc} pageNumber={3} displayedWidth={100} displayedHeight={140} displayedScale={1}
    plan={{ rasterScale: 1, outputScale: 1, canvasWidth: 100, canvasHeight: 140 } as never} enableTextLayer={false} deferRaster={deferRaster} />
)

describe('a PDF page leaving the drawn window', () => {
  it('lets pdf.js drop the page once it unmounts, and not before', async () => {
    const { cleanup, doc } = fakeDoc()
    const view = render(show(doc))
    view.rerender(show(doc, false))
    view.rerender(show(doc, true))
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(cleanup).not.toHaveBeenCalled()
    view.unmount()
    await waitFor(() => expect(cleanup).toHaveBeenCalledTimes(1))
  })
})
