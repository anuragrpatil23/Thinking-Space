import { useEffect, useMemo, useRef, type MutableRefObject } from 'react'
import type { View } from '@/vendor/foliate-js/view.js'
import type { DocumentFindSourceBlock } from '@/components/lego_blocks/units/DocumentFindBlock'
import type { EpubPageFlipRendererBlock } from '@/components/lego_blocks/units/epubPageFlipBlock'
import { findRangesBlock } from '@/components/lego_blocks/units/findRangesBlock'
import type { DocumentFindSpotBlock } from '@/services/lego_blocks/units/documentFindBlock'

interface SectionBlock { createDocument?: () => Promise<Document> }
type FindViewBlock = View & { getCFI: (index: number, range: Range) => string }
type PageWindowBlock = Window & { CSS?: typeof CSS; Highlight?: typeof Highlight }

const LIGHTS_BLOCK = ['ltm-find', 'ltm-find-current'] as const

/* Find in a book, chapter by chapter. A chapter is parsed to be read and let
   go; only the one on screen is laid out. The light is registered inside the
   chapter's own page, so nothing in the book changes. */
export function useEpubFindBlock({ viewRef, open, paged, rememberPlace }: {
  viewRef: MutableRefObject<View | null>
  open: boolean
  paged: () => boolean
  rememberPlace: () => void
}): DocumentFindSourceBlock {
  const live = useRef({ paged, rememberPlace })
  live.current = { paged, rememberPlace }
  const lit = useRef<{ spot: DocumentFindSpotBlock; needle: string } | null>(null)
  const left = useRef(false)

  const { source, paint } = useMemo(() => {
    const renderer = () => (viewRef.current?.renderer ?? null) as unknown as EpubPageFlipRendererBlock | null
    const sections = () => (viewRef.current?.book?.sections ?? []) as SectionBlock[]
    const rangesOf = async (part: number, needle: string): Promise<{ ranges: Range[]; hasText: boolean }> => {
      const doc = await sections()[part]?.createDocument?.()
      if (!doc) return { ranges: [], hasText: false }
      const body = doc.body ?? doc.documentElement
      return { ranges: findRangesBlock(body, needle), hasText: /\S/.test(body.textContent ?? '') }
    }
    const inSight = (range: Range, doc: Document): boolean => {
      const showing = renderer()
      const frame = doc.defaultView?.frameElement?.getBoundingClientRect()
      if (!showing || !frame) return false
      const box = showing.getBoundingClientRect()
      const word = range.getBoundingClientRect()
      const x = frame.left + word.left
      const y = frame.top + word.top
      if (!live.current.paged()) return y > box.top && y + word.height < box.bottom
      const pagesLeft = box.left + (box.width - showing.size) / 2
      return x >= pagesLeft && x < pagesLeft + showing.size
    }
    /** Lights the chapters laid out; true when the spot asked for is in sight. */
    const paint = (): boolean => {
      const now = lit.current
      let seen = false
      for (const { doc, index } of renderer()?.getContents() ?? []) {
        const page = doc.defaultView as PageWindowBlock | null
        if (!doc.body) continue
        const ranges = now ? findRangesBlock(doc.body, now.needle) : []
        const spot = now && index === now.spot.part ? ranges[now.spot.index] : undefined
        if (spot && inSight(spot, doc)) seen = true
        if (!page?.CSS?.highlights || !page.Highlight) continue
        for (const name of LIGHTS_BLOCK) page.CSS.highlights.delete(name)
        if (ranges.length === 0) continue
        page.CSS.highlights.set('ltm-find', new page.Highlight(...ranges.filter((range) => range !== spot)))
        if (spot) page.CSS.highlights.set('ltm-find-current', new page.Highlight(spot))
      }
      return seen
    }

    const source: DocumentFindSourceBlock = {
      parts: () => sections().length,
      startPart: () => renderer()?.getContents()[0]?.index ?? 0,
      read: async (part, needle) => {
        const { ranges, hasText } = await rangesOf(part, needle)
        return { count: ranges.length, hasText }
      },
      show: (spot, needle) => {
        const asked = { spot, needle }
        lit.current = asked
        if (paint()) return
        void rangesOf(spot.part, needle).then(async ({ ranges }) => {
          const view = viewRef.current as FindViewBlock | null
          if (!view || !ranges[spot.index] || lit.current !== asked) return
          if (!left.current) { left.current = true; live.current.rememberPlace() }
          await view.goTo(view.getCFI(spot.part, ranges[spot.index]))
          paint()
        }).catch(() => undefined)
      },
      clear: () => { lit.current = null; paint() },
    }
    return { source, paint }
  }, [viewRef])

  /* A chapter come to by turning pages is lit as it arrives. */
  useEffect(() => {
    const view = viewRef.current
    left.current = false
    if (!open || !view) return
    const onLoad = () => { requestAnimationFrame(() => { if (lit.current) paint() }) }
    view.addEventListener('load', onLoad)
    return () => view.removeEventListener('load', onLoad)
  }, [open, paint, viewRef])

  return source
}
