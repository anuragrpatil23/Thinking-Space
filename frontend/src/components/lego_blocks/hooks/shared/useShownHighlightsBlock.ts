import { useCallback, useEffect, useRef } from 'react'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'

const registryBlock = () => (typeof CSS !== 'undefined' ? CSS.highlights : undefined)

/**
 * Named highlights of the browser (`CSS.highlights`) that are registered only while their page is the one
 * in front. The registry is the window's, not the page's: a note kept behind another tab left its marks in
 * it, and WebKit then painted them over the heading of the page in front (iPhone and iPad, 2026-12-25).
 * `put(name, null)` takes one away.
 */
export function useShownHighlightsBlock(): (name: string, highlight: Highlight | null) => void {
  const mine = useRef(new Map<string, Highlight>()).current
  const active = useRouteActivityListenerBlock((shown) => {
    for (const [name, highlight] of mine) {
      if (shown) registryBlock()?.set(name, highlight)
      else registryBlock()?.delete(name)
    }
  })
  useEffect(() => () => { for (const name of mine.keys()) registryBlock()?.delete(name) }, [mine])

  return useCallback((name, highlight) => {
    if (highlight) mine.set(name, highlight)
    else mine.delete(name)
    if (highlight && active.current) registryBlock()?.set(name, highlight)
    else registryBlock()?.delete(name)
  }, [active, mine])
}
