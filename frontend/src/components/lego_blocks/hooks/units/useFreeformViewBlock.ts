import { useEffect, useMemo, useRef, useState } from 'react'
import {
  clampFreeformViewBlock, freeformStartBlock, type FreeformViewBlock, type FreeformWorldBlock,
} from '@/services/lego_blocks/units/freeformCanvasViewBlock'

// How long after the last move the board counts as still moving: while it
// moves it is one picture slid and scaled by the compositor, and once it
// settles it is drawn again, sharp, at the scale it came to rest at.
const SETTLE_MS = 160
// A flick: the share of its speed the board keeps each millisecond, and the
// speed (px/ms) under which it has stopped.
const GLIDE_KEEP_PER_MS = 0.9965
const GLIDE_MIN_SPEED = 0.03

type NextViewBlock = (now: FreeformViewBlock) => FreeformViewBlock

/** The ways to move the board. The same object for as long as the canvas stands. */
export interface FreeformMoverBlock {
  /** The view as it is now, ahead of what is drawn. */
  now: () => FreeformViewBlock
  /** The person moves it: kept in sight, and drawn at most once a frame. */
  move: (next: NextViewBlock) => void
  /** It is placed, not moved (it opened, or it grew): drawn now, and the cards keep answering the pointer. */
  place: (next: NextViewBlock) => void
  /** To the middle, at the person's asking: placed, kept in sight, and theirs from then on. */
  centre: (next: NextViewBlock) => void
  /** Back to where it opened, which it then follows again. */
  reset: (start: FreeformViewBlock) => void
  isMovedByHand: () => boolean
  /** What `move` keeps the board within: told by whoever measures. */
  setRoom: (world: FreeformWorldBlock, visible: { w: number; h: number }) => void
  /** Goes on by itself at this speed (px/ms), and slows. */
  glide: (vx: number, vy: number) => void
  stopGlide: () => void
}

/** Where the board stands, and that it is being moved. */
export function useFreeformViewBlock(): { view: FreeformViewBlock; moving: boolean; mover: FreeformMoverBlock } {
  const [view, setView] = useState<FreeformViewBlock>(freeformStartBlock)
  const [moving, setMoving] = useState(false)
  // Every move writes here at once, and the page is told at most once a frame:
  // a trackpad sends more events than the screen draws, and each told change
  // redraws the canvas's controls and map.
  const nowRef = useRef(view)

  const { mover, dispose } = useMemo(() => {
    let frame: number | null = null
    let settle: ReturnType<typeof setTimeout> | null = null
    let glide: number | null = null
    let isMoving = false
    let movedByHand = false
    // Read from what the last measure kept, not from the page: asking the page
    // for a size on every move can make it lay the whole board out again.
    let room: { world: FreeformWorldBlock; visible: { w: number; h: number } } | null = null
    const clamp = (next: FreeformViewBlock) => (room ? clampFreeformViewBlock(next, room.world, room.visible) : next)

    const slide = (next: FreeformViewBlock) => {
      movedByHand = true
      nowRef.current = next
      frame ??= requestAnimationFrame(() => { frame = null; setView(nowRef.current) })
      if (!isMoving) { isMoving = true; setMoving(true) }
      if (settle !== null) clearTimeout(settle)
      settle = setTimeout(() => { settle = null; isMoving = false; setMoving(false) }, SETTLE_MS)
    }
    const place = (next: FreeformViewBlock) => { nowRef.current = next; setView(next) }
    const stopGlide = () => {
      if (glide !== null) cancelAnimationFrame(glide)
      glide = null
    }
    const mover: FreeformMoverBlock = {
      now: () => nowRef.current,
      move: next => slide(clamp(next(nowRef.current))),
      place: next => place(next(nowRef.current)),
      centre: next => { movedByHand = true; place(clamp(next(nowRef.current))) },
      reset: start => { slide(start); movedByHand = false },
      isMovedByHand: () => movedByHand,
      setRoom: (world, visible) => { room = { world, visible } },
      glide: (vx, vy) => {
        let last = performance.now()
        const step = (time: number) => {
          const dt = Math.min(34, time - last)
          last = time
          const keep = Math.pow(GLIDE_KEEP_PER_MS, dt)
          vx *= keep
          vy *= keep
          if (Math.hypot(vx, vy) < GLIDE_MIN_SPEED) { glide = null; return }
          mover.move(now => ({ ...now, x: now.x + vx * dt, y: now.y + vy * dt }))
          glide = requestAnimationFrame(step)
        }
        glide = requestAnimationFrame(step)
      },
      stopGlide,
    }
    const dispose = () => {
      if (frame !== null) cancelAnimationFrame(frame)
      if (settle !== null) clearTimeout(settle)
      frame = null
      settle = null
      isMoving = false
      stopGlide()
    }
    return { mover, dispose }
  }, [])
  useEffect(() => dispose, [dispose])

  return { view, moving, mover }
}
