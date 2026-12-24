import { useCallback, useEffect, useState, type RefObject } from 'react'
import type { ChainSessionTranscriptBlock } from '@/services/lego_blocks/integrations/getChainTranscriptBlock'

/** The name the matched words are painted under (`::highlight()`). */
export const TRANSCRIPT_SEARCH_HIGHLIGHT_BLOCK = 'tx-search'
/** Enough to light a screenful many times over; a one-letter query in a long
 *  chain would otherwise build tens of thousands of ranges. */
const MAX_HIGHLIGHTS = 2000

/** Finding words in an open transcript, and going from hit to hit or from prompt
    to prompt. */
export function useTranscriptSearchBlock({ paneRef, query, parts, selected }: {
  /** The pane that scrolls. */
  paneRef: RefObject<HTMLElement | null>
  /** In lower case; empty when nothing is searched for. */
  query: string
  /** What the pane shows: the hits are counted again when it changes. */
  parts: ChainSessionTranscriptBlock[] | null
  selected: 'all' | number
}) {
  const [hitCount, setHitCount] = useState(0)
  const [hitCursor, setHitCursor] = useState(0)

  /** Rows carrying `attr`, in document order, inside the pane. */
  const marked = useCallback(
    (attr: string) => Array.from(paneRef.current?.querySelectorAll<HTMLElement>(`[${attr}]`) ?? []),
    [paneRef],
  )

  /** j/k: the next prompt below (or above) the top of the pane. */
  const stepPrompt = useCallback((dir: 1 | -1) => {
    const pane = paneRef.current
    if (!pane) return
    const top = pane.getBoundingClientRect().top
    const prompts = marked('data-tx-prompt')
    const target = dir === 1
      ? prompts.find(el => el.getBoundingClientRect().top - top > 24)
      : [...prompts].reverse().find(el => el.getBoundingClientRect().top - top < -8)
    target?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [marked, paneRef])

  const stepHit = useCallback((dir: 1 | -1) => {
    const hits = marked('data-tx-hit')
    if (!hits.length) return
    const next = ((hitCursor - 1 + dir) % hits.length + hits.length) % hits.length
    setHitCursor(next + 1)
    hits[next].scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [marked, hitCursor])

  // Hits are marked by the views as they render; count them after layout,
  // then paint the matched words. The CSS Custom Highlight API paints ranges
  // without touching the DOM, so it works inside rendered markdown and never
  // fights React over text nodes.
  useEffect(() => {
    setHitCursor(0)
    const registry = (globalThis.CSS as { highlights?: Map<string, unknown> } | undefined)?.highlights
    const HighlightCtor = (globalThis as { Highlight?: new (...r: Range[]) => unknown }).Highlight
    const raf = requestAnimationFrame(() => {
      const hits = query ? marked('data-tx-hit') : []
      setHitCount(hits.length)
      if (!registry || !HighlightCtor) return
      registry.delete(TRANSCRIPT_SEARCH_HIGHLIGHT_BLOCK)
      if (!hits.length) return
      const ranges: Range[] = []
      for (const el of hits) {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
        for (let node = walker.nextNode(); node && ranges.length < MAX_HIGHLIGHTS; node = walker.nextNode()) {
          const text = node.textContent?.toLowerCase() ?? ''
          for (let at = text.indexOf(query); at >= 0 && ranges.length < MAX_HIGHLIGHTS; at = text.indexOf(query, at + query.length)) {
            const r = document.createRange()
            r.setStart(node, at)
            r.setEnd(node, at + query.length)
            ranges.push(r)
          }
        }
      }
      registry.set(TRANSCRIPT_SEARCH_HIGHLIGHT_BLOCK, new HighlightCtor(...ranges))
    })
    return () => {
      cancelAnimationFrame(raf)
      registry?.delete(TRANSCRIPT_SEARCH_HIGHLIGHT_BLOCK)
    }
  }, [query, parts, selected, marked])

  return { hitCount, hitCursor, stepHit, stepPrompt }
}
