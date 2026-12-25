import { Suspense, useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { useScrollMemoryBlock } from '@/components/lego_blocks/hooks/useScrollMemoryBlock'
import type { ReadingViewFoundBlock } from '@/components/lego_blocks/units/readingViewsFoundBlock'
import { scrollParentBlock } from '@/components/lego_blocks/units/scrollParentBlock'
import { LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'

/** A found view in Reading's pane. Back and Forward return to where it was left, as they do in a note. */
export default function ReadingFoundViewBlock({ view: { id, label, View } }: { view: ReadingViewFoundBlock }) {
  const box = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLElement | null>(null)
  const [shown, setShown] = useState(false)
  // Its content stands and it is in front: the iPhone draws the page behind Reading's list first, where nothing scrolls.
  // Kept as state, so that the frame has put the page it opens at its top before the place is given back.
  const inFront = useRouteActivityBlock()
  const [ready, setReady] = useState(false)
  useLayoutEffect(() => setReady(shown && inFront), [inFront, shown])
  const onShown = useCallback(() => setShown(true), [])
  useLayoutEffect(() => { scroller.current = scrollParentBlock(box.current) }, [])
  useScrollMemoryBlock(`reading:${id}`, scroller, ready, route => {
    const [path, search] = route.split('?')
    return path === '/reading' && new URLSearchParams(search).get('view') === id
  })
  return (
    <div ref={box} className="ltm-page">
      <Suspense fallback={<LoadingStateBlock shape="pane" label={`Opening ${label}`} />}><View onShown={onShown} /></Suspense>
    </div>
  )
}
