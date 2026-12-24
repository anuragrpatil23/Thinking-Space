import { useCallback, useRef, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import type { FreeformMoverBlock } from '@/components/lego_blocks/hooks/units/useFreeformViewBlock'
import { zoomFreeformViewBlock, type FreeformViewBlock } from '@/services/lego_blocks/units/freeformCanvasViewBlock'

const INTERACTIVE_SELECTOR = 'button, a, input, textarea, select, label, [contenteditable="true"], [role="button"]'
// Where a finger is writing, not moving the board.
const TEXT_ENTRY_SELECTOR = 'input, textarea, select, [contenteditable="true"]'
// How far a pointer travels before the board is taken hold of.
const HOLD_PX_MOUSE = 4
const HOLD_PX_HAND = 8
// The speed (px/ms) that makes a lift a flick, and how long a finger may rest
// before lifting and still count as flicking.
const GLIDE_START_SPEED = 0.2
const GLIDE_REST_MS = 90
// After the board was moved, the click the lift would send to a card is dropped.
const CLICK_QUIET_MS = 350

type CanvasPointerBlock = ReactPointerEvent<HTMLDivElement>

const captureBlock = (el: HTMLDivElement, id: number) => {
  try { el.setPointerCapture(id) } catch { /* the pointer is already gone */ }
}

/**
 * The board moved by a mouse, a finger or the Pencil.
 *
 * By hand it works as a trackpad does on the desktop: one finger moves the board from anywhere on
 * it, cards included (a card is still tapped, since the board is only taken hold of once the finger
 * travels); two fingers pinch around the point between them and move it at the same time; a flick
 * keeps going and slows. A mouse cannot drag from a card, which it clicks.
 */
export function useFreeformHandsBlock(mover: FreeformMoverBlock) {
  // Every pointer down on the canvas; two of them are a pinch.
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const drag = useRef<{ id: number; startX: number; startY: number; from: FreeformViewBlock; held: boolean } | null>(null)
  const pinch = useRef<{ dist: number; midX: number; midY: number; left: number; top: number; from: FreeformViewBlock } | null>(null)
  // The moving finger's recent speed, for the flick when it lifts.
  const track = useRef({ x: 0, y: 0, t: 0, vx: 0, vy: 0 })
  const quietUntil = useRef(0)
  const isTouched = useCallback(() => pointers.current.size > 0, [])

  const hold = (id: number, x: number, y: number, time: number, held: boolean) => {
    drag.current = { id, startX: x, startY: y, from: mover.now(), held }
    track.current = { x, y, t: time, vx: 0, vy: 0 }
  }
  const startPinch = (el: HTMLDivElement) => {
    const [a, b] = [...pointers.current.values()]
    if (!a || !b) return
    const { left, top } = el.getBoundingClientRect()
    pinch.current = {
      dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      midX: (a.x + b.x) / 2 - left,
      midY: (a.y + b.y) / 2 - top,
      left,
      top,
      from: mover.now(),
    }
    drag.current = null
    for (const id of pointers.current.keys()) captureBlock(el, id)
  }
  // Zoom around the point the fingers started on, and carry the board
  // with them as that point moves.
  const movePinch = (p: NonNullable<typeof pinch.current>) => {
    const [a, b] = [...pointers.current.values()]
    if (!a || !b) return
    const midX = (a.x + b.x) / 2 - p.left
    const midY = (a.y + b.y) / 2 - p.top
    const zoomed = zoomFreeformViewBlock(p.from, Math.hypot(a.x - b.x, a.y - b.y) / p.dist, p.midX, p.midY)
    mover.move(() => ({ ...zoomed, x: zoomed.x + (midX - p.midX), y: zoomed.y + (midY - p.midY) }))
  }

  const onPointerDown = (e: CanvasPointerBlock) => {
    const byHand = e.pointerType !== 'mouse'
    if (!byHand && e.button !== 0) return
    if ((e.target as HTMLElement).closest(byHand ? TEXT_ENTRY_SELECTOR : INTERACTIVE_SELECTOR)) return
    mover.stopGlide()
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2) startPinch(e.currentTarget)
    // The pointer is taken hold of only once it moves: a click or a double-click
    // on a box (to write in it) has to reach the box, not the canvas.
    else if (pointers.current.size === 1) hold(e.pointerId, e.clientX, e.clientY, e.timeStamp, false)
  }
  const onPointerMove = (e: CanvasPointerBlock) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pinch.current) return movePinch(pinch.current)
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    if (!d.held) {
      const travel = e.pointerType === 'mouse' ? HOLD_PX_MOUSE : HOLD_PX_HAND
      if (Math.abs(e.clientX - d.startX) + Math.abs(e.clientY - d.startY) < travel) return
      d.held = true
      captureBlock(e.currentTarget, e.pointerId)
    }
    const t = track.current
    const dt = e.timeStamp - t.t
    if (dt > 0) {
      // Smoothed, so one jittery last sample does not set the flick.
      track.current = {
        x: e.clientX,
        y: e.clientY,
        t: e.timeStamp,
        vx: 0.7 * ((e.clientX - t.x) / dt) + 0.3 * t.vx,
        vy: 0.7 * ((e.clientY - t.y) / dt) + 0.3 * t.vy,
      }
    }
    const { from, startX, startY } = d
    mover.move(() => ({ ...from, x: from.x + e.clientX - startX, y: from.y + e.clientY - startY }))
  }
  const endDrag = (e: CanvasPointerBlock) => {
    if (!pointers.current.delete(e.pointerId)) return
    if (pinch.current) {
      if (pointers.current.size >= 2) return
      pinch.current = null
      quietUntil.current = performance.now() + CLICK_QUIET_MS
      // The finger still down goes on moving the board from where it is.
      const rest = [...pointers.current.entries()][0]
      if (rest) hold(rest[0], rest[1].x, rest[1].y, e.timeStamp, true)
      return
    }
    const d = drag.current
    if (d?.id !== e.pointerId) return
    drag.current = null
    if (!d.held) return
    quietUntil.current = performance.now() + CLICK_QUIET_MS
    const { vx, vy, t } = track.current
    const flicked = e.type === 'pointerup' && e.pointerType !== 'mouse'
      && e.timeStamp - t < GLIDE_REST_MS && Math.hypot(vx, vy) >= GLIDE_START_SPEED
    if (flicked) mover.glide(vx, vy)
  }
  // The lift that ends a move is not a tap on the card under it.
  const onClickCapture = (e: ReactMouseEvent) => {
    if (performance.now() < quietUntil.current) { e.stopPropagation(); e.preventDefault() }
  }

  return { isTouched, handlers: { onPointerDown, onPointerMove, onPointerUp: endDrag, onPointerCancel: endDrag, onClickCapture } }
}
