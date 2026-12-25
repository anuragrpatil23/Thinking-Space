// @vitest-environment jsdom
import { render, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import RouteActivityProviderBlock from '@/components/lego_blocks/units/RouteActivityProviderBlock'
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

  it('gives back the picture that was replaced and the one it had last', async () => {
    const { doc } = fakeDoc()
    const pictures: HTMLCanvasElement[] = []
    const make = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation(((name: string) => { const made = make(name); if (name === 'canvas') pictures.push(made as HTMLCanvasElement); return made }) as never)
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as never)
    const view = render(show(doc, false))
    const onPage = () => view.container.querySelector('canvas')
    await waitFor(() => expect(onPage()?.width).toBe(100))
    view.rerender(show(doc, true))
    view.rerender(show(doc, false)) // drawn again
    await waitFor(() => expect(pictures.filter(each => each.width === 100)).toEqual([onPage()]))
    await waitFor(() => expect(pictures.length).toBeGreaterThan(1))
    view.unmount()
    await waitFor(() => expect(pictures.every(each => each.width === 0)).toBe(true))
    vi.restoreAllMocks()
  })

  it.each([['in view keeps its picture', 100, true], ['drawn ahead lets it go, and is drawn again on return', 5000, false]])('behind another tab a page %s', async (_, top, isKept) => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as never)
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top, bottom: top + 140 } as DOMRect)
    const { doc } = fakeDoc()
    const tab = (active: boolean) => <RouteActivityProviderBlock active={active}>{show(doc, false)}</RouteActivityProviderBlock>
    const view = render(tab(true))
    const picture = () => view.container.querySelector('canvas')
    await waitFor(() => expect(picture()?.width).toBe(100))
    await new Promise(resolve => setTimeout(resolve, 30))
    const before = picture()
    view.rerender(tab(false))
    expect(picture()).toBe(isKept ? before : null)
    view.rerender(tab(true))
    await waitFor(() => expect(picture()?.width).toBe(100))
    expect(picture() === before).toBe(isKept)
    vi.restoreAllMocks()
  })
})
