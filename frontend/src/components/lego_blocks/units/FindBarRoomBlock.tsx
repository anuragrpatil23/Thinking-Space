import { useLayoutEffect, type RefObject } from 'react'

/** The find bar's own height and the gap above it (NoteFindBarBlock, useNoteFindBarBlock). */
const ROOM_PX = 46

/**
 * On an iPhone or iPad the note begins under its find bar: the bar is as wide as the page there, or nearly, and lay on
 * the title. A note that is already scrolled does not move when the room comes or goes.
 */
export default function FindBarRoomBlock({ scrollRef }: { scrollRef: RefObject<HTMLElement> }) {
  useLayoutEffect(() => {
    const scroller = scrollRef.current
    if (!scroller) return undefined
    if (scroller.scrollTop > 0) scroller.scrollTop += ROOM_PX
    return () => { if (scroller.scrollTop > 0) scroller.scrollTop -= ROOM_PX }
  }, [scrollRef])
  return <div aria-hidden="true" data-find-room="" className="shrink-0" style={{ height: ROOM_PX }} />
}
