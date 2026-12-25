import { useEffect, useRef } from 'react'
import { scrollParentBlock } from '@/components/lego_blocks/units/scrollParentBlock'

/** So long before the end the next part is asked for, so that one rarely sees the end. */
const BEFORE = '600px 0px'

/** The end of a list that is drawn as far as one scrolls: tells when it is near. Give a new `onNear` with each part, and it looks again, for a part that did not fill the screen. */
export function NearEndBlock({ onNear }: { onNear: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new IntersectionObserver((entries) => { if (entries.some(entry => entry.isIntersecting)) onNear() }, { root: scrollParentBlock(element), rootMargin: BEFORE })
    observer.observe(element)
    return () => observer.disconnect()
  }, [onNear])
  return <div ref={ref} aria-hidden className="h-px" />
}
