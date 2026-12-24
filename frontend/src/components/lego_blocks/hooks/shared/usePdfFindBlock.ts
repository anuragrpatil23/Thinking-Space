import { useEffect, useMemo, useRef, type MutableRefObject } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { DocumentFindSourceBlock } from '@/components/lego_blocks/units/DocumentFindBlock'
import { sharedFindHighlightsBlock } from '@/components/lego_blocks/hooks/units/useNoteFindInViewBlock'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { findRangesBlock } from '@/components/lego_blocks/units/findRangesBlock'
import { findInTextBlock, type DocumentFindSpotBlock } from '@/services/lego_blocks/units/documentFindBlock'

/* How far down the pane a found word is put, and what counts as in sight. */
const SHOWN_AT_BLOCK = 0.35
const FOOT_PX_BLOCK = 64
/* The find bar itself, over the top of the page. */
const BAR_PX_BLOCK = 52

interface TextRunBlock { str: string; hasEOL: boolean; transform: number[]; height: number }

/* Find in a PDF. The words come from the file, page by page; the light on
   them comes from the text layers of the drawn pages, so it follows any zoom. */
export function usePdfFindBlock({ doc, open, viewportRef, pageRefs, pageNumber, scaleOf, travelTo, rememberPlace }: {
  doc: PDFDocumentProxy | null
  open: boolean
  viewportRef: MutableRefObject<HTMLElement | null>
  pageRefs: MutableRefObject<Map<number, HTMLDivElement>>
  pageNumber: number
  scaleOf: (page: number) => number
  travelTo: (top: number, page?: number) => void
  rememberPlace: () => void
}): DocumentFindSourceBlock {
  const live = useRef({ doc, pageNumber, scaleOf, travelTo, rememberPlace })
  live.current = { doc, pageNumber, scaleOf, travelTo, rememberPlace }
  const lit = useRef<{ spot: DocumentFindSpotBlock; needle: string; sideways: boolean } | null>(null)
  const ranges = useRef<Range[]>([])
  const left = useRef(false)
  /* A book behind another tab takes its lights with it (useShownHighlightsBlock). */
  const light = useRef((_shown: boolean) => {})
  const active = useRouteActivityListenerBlock((shown) => light.current(shown))

  const { source, paint, unpaint } = useMemo(() => {
    const runsOf = async (page: number): Promise<TextRunBlock[]> => {
      const { doc: current } = live.current
      if (!current) return []
      const proxy = await current.getPage(page)
      const { items } = await proxy.getTextContent()
      /* Only pages nobody is looking at: a drawn page keeps what it holds. */
      if (!pageRefs.current.get(page)?.querySelector('canvas')) proxy.cleanup()
      return items.filter((item): item is typeof item & TextRunBlock => 'str' in item)
    }
    const textOf = (runs: readonly TextRunBlock[]) => runs.map((run) => (run.hasEOL ? `${run.str}\n` : run.str)).join('')

    const unpaint = () => {
      const lights = sharedFindHighlightsBlock()
      for (const range of ranges.current) { lights?.all.delete(range); lights?.current.delete(range) }
      ranges.current = []
    }
    const paint = () => {
      unpaint()
      const now = lit.current
      const pane = viewportRef.current
      if (!now || !pane || !active.current) return
      const lights = sharedFindHighlightsBlock()
      for (const layer of pane.querySelectorAll<HTMLElement>('[data-page] .textLayer')) {
        const page = Number(layer.closest('[data-page]')!.getAttribute('data-page'))
        findRangesBlock(layer, now.needle).forEach((range, index) => {
          ranges.current.push(range)
          const isSpot = page === now.spot.part + 1 && index === now.spot.index
          lights?.[isSpot ? 'current' : 'all'].add(range)
          if (!isSpot || !now.sideways) return
          /* Zoomed in, the word may be off to one side. */
          now.sideways = false
          const word = range.getBoundingClientRect()
          const box = pane.getBoundingClientRect()
          if (word.right > box.right) pane.scrollLeft += word.right - box.right + FOOT_PX_BLOCK
          else if (word.left < box.left) pane.scrollLeft -= box.left - word.left + FOOT_PX_BLOCK
        })
      }
    }

    const source: DocumentFindSourceBlock = {
      parts: () => live.current.doc?.numPages ?? 0,
      startPart: () => live.current.pageNumber - 1,
      read: async (part, needle) => {
        const text = textOf(await runsOf(part + 1))
        return { count: findInTextBlock(text, needle).length, hasText: /\S/.test(text) }
      },
      show: (spot, needle) => {
        const asked = { spot, needle, sideways: true }
        lit.current = asked
        paint()
        const page = spot.part + 1
        void runsOf(page).then(async (runs) => {
          const { doc: current } = live.current
          const found = findInTextBlock(textOf(runs), needle)[spot.index]
          if (!current || !found) return
          let at = 0
          const run = runs.find((each) => { at += each.str.length + (each.hasEOL ? 1 : 0); return at > found.from })
          const proxy = await current.getPage(page)
          const pane = viewportRef.current
          const sheet = pageRefs.current.get(page)?.getBoundingClientRect()
          if (!run || !pane || !sheet || lit.current !== asked) return
          const y = proxy.getViewport({ scale: 1 }).convertToViewportPoint(run.transform[4], run.transform[5] + run.height)[1]
          const box = pane.getBoundingClientRect()
          const under = (parseFloat(getComputedStyle(pane).scrollPaddingTop) || 0) + BAR_PX_BLOCK
          const inPane = sheet.top - box.top + y * live.current.scaleOf(page)
          if (inPane > under && inPane < box.height - FOOT_PX_BLOCK) return
          if (!left.current) { left.current = true; live.current.rememberPlace() }
          live.current.travelTo(pane.scrollTop + inPane - under - (box.height - under) * SHOWN_AT_BLOCK, page)
        }).catch(() => undefined)
      },
      clear: () => { lit.current = null; unpaint() },
    }
    return { source, paint, unpaint }
  }, [active, pageRefs, viewportRef])
  light.current = (shown) => { if (shown) paint(); else unpaint() }

  /* Pages are drawn after they are gone to, and drawn again: light them then. */
  useEffect(() => {
    const pane = viewportRef.current
    left.current = false
    if (!open || !pane) return
    let frame = 0
    const observer = new MutationObserver(() => {
      if (!frame && lit.current) frame = requestAnimationFrame(() => { frame = 0; paint() })
    })
    observer.observe(pane, { childList: true, subtree: true })
    return () => { observer.disconnect(); cancelAnimationFrame(frame) }
  }, [open, paint, viewportRef])

  return source
}
