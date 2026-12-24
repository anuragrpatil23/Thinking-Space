import { useCallback, useMemo, useRef, useState, type TouchEvent, type UIEvent, type WheelEvent } from 'react'
import { createTopNudgeCounterBlock } from '@/services/lego_blocks/units/topNudgeCounterBlock'

/** How the greeting over the file list answers the tree's scrolling: `treeScrollProps` go on the box that scrolls. */
export function useExplorerGreetingBlock() {
  /* Easter egg: already at the top of the tree, keep scrolling up — three
     separate scrolls, each within 2s of the last — and Clawd comes back to
     the greeting row to say hello (ExplorerGreetingBlock draws it). The
     scroll that brings you to the top doesn't count, scrolling down starts
     over, and the explorer itself never moves: a visible pull (the whole
     explorer sliding with the fingers) was here before, and plain scrolling
     felt smoother without it. Telling one scroll from the next is
     topNudgeCounterBlock's job. */
  const [helloNonce, setHelloNonce] = useState(0)
  /* iOS-style large title: big at rest at the top, small once the tree
     scrolls. Once small it stays small for the session — coming back up
     never grows it again. */
  const [largeGreeting, setLargeGreeting] = useState(true)
  const largeGreetingRef = useRef(true)
  largeGreetingRef.current = largeGreeting
  const topNudgeRef = useRef(createTopNudgeCounterBlock())
  const topTouchRef = useRef({ y: null as number | null, counted: false })
  const sayTopHelloBlock = useCallback(() => setHelloNonce((count) => count + 1), [])

  const treeScrollProps = useMemo(() => ({
    onScroll: (event: UIEvent<HTMLDivElement>) => {
      if (event.currentTarget.scrollTop > 8 && largeGreetingRef.current) {
        largeGreetingRef.current = false
        setLargeGreeting(false)
      }
    },
    onWheel: (event: WheelEvent<HTMLDivElement>) => {
      const tree = event.currentTarget
      if (topNudgeRef.current.wheel(event.deltaY, tree.scrollTop <= 0, performance.now())) sayTopHelloBlock()
    },
    onTouchStart: (event: TouchEvent<HTMLDivElement>) => {
      topTouchRef.current = { y: event.touches[0]?.clientY ?? null, counted: false }
    },
    onTouchMove: (event: TouchEvent<HTMLDivElement>) => {
      const state = topTouchRef.current
      const y = event.touches[0]?.clientY
      if (state.y === null || y === undefined || state.counted) return
      /* A finger moving down is a scroll up; 24px so a tap isn't one. */
      const moved = y - state.y
      if (Math.abs(moved) < 24) return
      state.counted = true
      const tree = event.currentTarget
      if (topNudgeRef.current.touch(moved > 0, tree.scrollTop <= 0, performance.now())) sayTopHelloBlock()
    },
  }), [sayTopHelloBlock])

  return { largeGreeting, helloNonce, treeScrollProps }
}
