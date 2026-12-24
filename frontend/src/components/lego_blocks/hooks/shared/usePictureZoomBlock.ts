import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import {
  closerPictureScaleBlock, keepPictureInRoomBlock, PICTURE_MAX_SCALE_BLOCK, startPictureViewBlock, wholePictureScaleBlock, zoomPictureBlock,
  type PicturePointBlock, type PictureSizeBlock, type PictureStartBlock, type PictureViewBlock,
} from '@/services/lego_blocks/units/pictureZoomBlock'

// A picture under the hand: pinch, wheel, drag, double-click and keys, as in Preview. The boards'
// canvases (useInfiniteCanvasBlock, FreeformCanvasBlock) are places to be in, with room past their
// edges and things on them to press; a picture is one thing, held inside its room.
//
// A move writes the style itself and tells React only the percentage: a trackpad sends more events
// than the screen draws.

const STEP = 1.25
const KEY_PAN = 80
/** One notch of a wheel is 100 and more, a trackpad's pinch a few: neither jumps. */
const MOST_WHEEL = 25
const HOLD_PX = { mouse: 3, hand: 8 }
const DOUBLE_MS = 400
const DOUBLE_PX = 24
const SWIPE_PX = 60
const SMOOTH = 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)'
/** A flick: what is left of its speed after each millisecond, and the speeds (px/ms) at which it starts and ends. */
const GLIDE = { keep: 0.9965, start: 0.2, end: 0.03, restMs: 60 }

export interface PictureZoomBlock {
  room: RefObject<HTMLDivElement>
  picture: RefObject<HTMLDivElement>
  /** Of its real size. */
  percent: number
  canGrow: boolean
  canShrink: boolean
  /** On a tile of the Home canvas, which has the gestures itself: fitted, and nothing else. */
  isStill: boolean
  larger: () => void
  smaller: () => void
  /** Back to how it opened. */
  fit: () => void
  /** A zoom key or an arrow: true when it was one, and it is done. */
  onKey: (event: KeyboardEvent) => boolean
  /** Whether the click that is being heard ended a drag. */
  wasMoved: () => boolean
}

/** The picture as it stands in its room, and what moves it. */
function usePictureView(starts: PictureStartBlock) {
  const room = useRef<HTMLDivElement>(null)
  const picture = useRef<HTMLDivElement>(null)
  const view = useRef<PictureViewBlock>({ x: 0, y: 0, scale: 1 })
  const sizes = useRef<{ picture: PictureSizeBlock; room: PictureSizeBlock } | null>(null)
  /** At the scale it opened at, wherever it was moved to. */
  const isAsOpened = useRef(true)
  const [shown, setShown] = useState({ percent: 100, canGrow: true, canShrink: false })

  const draw = useCallback((next: PictureViewBlock, { smooth = false, aside = 0 } = {}) => {
    view.current = next
    const element = picture.current
    const size = sizes.current
    if (!element || !size) return
    isAsOpened.current = Math.abs(next.scale - startPictureViewBlock(size.picture, size.room, starts).scale) < 0.001
    const density = window.devicePixelRatio || 1
    // On whole screen pixels: half a pixel off, a picture at its real size is blurred.
    const at = (value: number) => Math.round(value * density) / density
    element.style.transition = smooth && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? SMOOTH : 'none'
    element.style.transform = `translate(${at(next.x + aside)}px, ${at(next.y)}px) scale(${next.scale})`
    element.style.setProperty('--picture-scale', String(next.scale))
    const told = {
      percent: Math.round(next.scale * 100),
      canGrow: next.scale < PICTURE_MAX_SCALE_BLOCK - 0.001,
      canShrink: next.scale > wholePictureScaleBlock(size.picture, size.room) + 0.001,
    }
    setShown(was => (was.percent === told.percent && was.canGrow === told.canGrow && was.canShrink === told.canShrink ? was : told))
  }, [starts])

  const fit = useCallback((smooth = true) => {
    if (!sizes.current) return
    draw(startPictureViewBlock(sizes.current.picture, sizes.current.room, starts), { smooth })
  }, [draw, starts])

  const zoomTo = useCallback((scale: number, point?: PicturePointBlock) => {
    const size = sizes.current
    if (!size) return
    draw(zoomPictureBlock(view.current, scale, point ?? { x: size.room.width / 2, y: size.room.height / 2 }, size.picture, size.room), { smooth: true })
  }, [draw])

  const panBy = useCallback((x: number, y: number, smooth = false) => {
    const size = sizes.current
    if (!size) return
    const next = keepPictureInRoomBlock({ ...view.current, x: view.current.x + x, y: view.current.y + y }, size.picture, size.room)
    if (next.x === view.current.x && next.y === view.current.y) return
    draw(next, { smooth })
  }, [draw])

  // Another picture opens anew. In another room this one stays fitted, or as large as the person made it.
  useEffect(() => {
    const [roomElement, pictureElement] = [room.current, picture.current]
    if (!roomElement || !pictureElement || typeof ResizeObserver === 'undefined') return
    const measured = { room: { width: 0, height: 0 }, picture: { width: 0, height: 0 } }
    const observer = new ResizeObserver((entries) => {
      const was = measured.picture
      for (const { target, contentRect } of entries) measured[target === roomElement ? 'room' : 'picture'] = { width: contentRect.width, height: contentRect.height }
      if (!measured.room.width || !measured.room.height || !measured.picture.width || !measured.picture.height) return
      sizes.current = { ...measured }
      const isAnother = was.width !== measured.picture.width || was.height !== measured.picture.height
      if (isAnother) { fit(false); return }
      const scale = isAsOpened.current ? startPictureViewBlock(measured.picture, measured.room, starts).scale : view.current.scale
      draw(zoomPictureBlock(view.current, scale, { x: 0, y: 0 }, measured.picture, measured.room))
    })
    observer.observe(roomElement)
    observer.observe(pictureElement)
    return () => observer.disconnect()
  }, [draw, fit, starts])

  return { room, picture, view, sizes, isAsOpened, shown, draw, fit, zoomTo, panBy }
}

/** What a gesture needs of the view, and the two things it tells: that it moved, and that it was drawn aside. */
type HeldPictureBlock = Pick<ReturnType<typeof usePictureView>, 'view' | 'sizes' | 'isAsOpened' | 'draw' | 'fit' | 'zoomTo' | 'panBy'> & {
  moved: { current: boolean }
  swipe: { readonly current: ((by: 1 | -1) => boolean) | undefined }
}
type HeardBlock = Array<[string, (event: never) => void]>

function inRoomOf(element: HTMLElement, point: { clientX: number; clientY: number }): PicturePointBlock {
  const box = element.getBoundingClientRect()
  return { x: point.clientX - box.left, y: point.clientY - box.top }
}

/** The mouse and the fingers: a drag, a pinch, a flick, a draw aside and a double-click. */
function hearPointers(element: HTMLElement, { view, sizes, isAsOpened, moved, swipe, draw, fit, panBy, zoomTo }: HeldPictureBlock) {
  const pointers = new Map<number, PicturePointBlock>()
  let drag: { from: PicturePointBlock; view: PictureViewBlock; isHeld: boolean; aside: number } | null = null
  let pinch: { distance: number; middle: PicturePointBlock; view: PictureViewBlock } | null = null
  let speed = { x: 0, y: 0, at: 0 }
  let lastTap = { x: 0, y: 0, at: -Infinity }
  let glide = 0

  const twoFingers = () => {
    const [a, b] = [...pointers.values()]
    return { distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
  }
  const isLarger = () => {
    const size = sizes.current
    return !!size && (size.picture.width * view.current.scale > size.room.width + 1 || size.picture.height * view.current.scale > size.room.height + 1)
  }
  const stopGlide = () => { cancelAnimationFrame(glide) }
  const startGlide = () => {
    let last = performance.now()
    const step = (now: number) => {
      const passed = now - last
      last = now
      panBy(speed.x * passed, speed.y * passed)
      const keep = GLIDE.keep ** passed
      speed = { ...speed, x: speed.x * keep, y: speed.y * keep }
      if (Math.hypot(speed.x, speed.y) > GLIDE.end) glide = requestAnimationFrame(step)
    }
    glide = requestAnimationFrame(step)
  }

  const onDown = (event: PointerEvent) => {
    if ((event.pointerType === 'mouse' && event.button !== 0) || pointers.size === 2) return
    if (event.target instanceof Element && event.target.closest('button')) return
    stopGlide()
    if (pointers.size === 0) moved.current = false
    pointers.set(event.pointerId, inRoomOf(element, event))
    if (pointers.size === 2) {
      moved.current = true
      drag = null
      pinch = { ...twoFingers(), view: view.current }
      return
    }
    drag = { from: inRoomOf(element, event), view: view.current, isHeld: false, aside: 0 }
    speed = { x: 0, y: 0, at: event.timeStamp }
  }

  const onMove = (event: PointerEvent) => {
    const before = pointers.get(event.pointerId)
    const size = sizes.current
    if (!before || !size) return
    const point = inRoomOf(element, event)
    pointers.set(event.pointerId, point)
    if (pinch) {
      const now = twoFingers()
      draw(zoomPictureBlock(pinch.view, pinch.view.scale * (now.distance / pinch.distance), pinch.middle, size.picture, size.room, now.middle))
      return
    }
    if (!drag) return
    const by = { x: point.x - drag.from.x, y: point.y - drag.from.y }
    if (!drag.isHeld) {
      if (Math.hypot(by.x, by.y) < (event.pointerType === 'mouse' ? HOLD_PX.mouse : HOLD_PX.hand)) return
      drag.isHeld = true
      moved.current = true
      // Not at the press: a click would then be the room's, never the picture's.
      element.setPointerCapture(event.pointerId)
    }
    if (isLarger()) {
      const passed = Math.max(1, event.timeStamp - speed.at)
      speed = { x: (point.x - before.x) / passed, y: (point.y - before.y) / passed, at: event.timeStamp }
      draw(keepPictureInRoomBlock({ ...drag.view, x: drag.view.x + by.x, y: drag.view.y + by.y }, size.picture, size.room))
    } else if (swipe.current && event.pointerType !== 'mouse') {
      drag.aside = by.x
      draw(drag.view, { aside: by.x })
    }
  }

  const onUp = (event: PointerEvent) => {
    if (!pointers.delete(event.pointerId)) return
    if (pinch) {
      pinch = null
      // The finger that is left goes on moving it.
      const left = [...pointers.values()][0]
      drag = left ? { from: left, view: view.current, isHeld: true, aside: 0 } : null
      speed = { x: 0, y: 0, at: event.timeStamp }
      return
    }
    const ended = drag
    drag = null
    if (!ended || event.type === 'pointercancel') { draw(view.current); return }
    if (ended.aside) {
      const isTaken = Math.abs(ended.aside) > SWIPE_PX && swipe.current?.(ended.aside < 0 ? 1 : -1)
      draw(view.current, { smooth: !isTaken })
      return
    }
    if (ended.isHeld) {
      if (event.pointerType !== 'mouse' && event.timeStamp - speed.at < GLIDE.restMs && Math.hypot(speed.x, speed.y) > GLIDE.start) startGlide()
      return
    }
    // Heard here for the mouse and the finger alike: iOS does not always send a double-click.
    const tap = inRoomOf(element, event)
    if (event.timeStamp - lastTap.at < DOUBLE_MS && Math.hypot(tap.x - lastTap.x, tap.y - lastTap.y) < DOUBLE_PX) {
      lastTap = { ...lastTap, at: -Infinity }
      if (isAsOpened.current) zoomTo(closerPictureScaleBlock(view.current.scale), tap)
      else fit()
    } else lastTap = { ...tap, at: event.timeStamp }
  }

  const heard: HeardBlock = [['pointerdown', onDown], ['pointermove', onMove], ['pointerup', onUp], ['pointercancel', onUp]]
  return { heard, stopGlide, count: () => pointers.size }
}

/** The wheel and the trackpad. */
function hearTrackpad(element: HTMLElement, { view, sizes, draw, panBy }: HeldPictureBlock, fingers: { stopGlide: () => void; count: () => number }): HeardBlock {
  const onWheel = (event: WheelEvent) => {
    const size = sizes.current
    if (!size) return
    event.preventDefault()
    fingers.stopGlide()
    if (!event.ctrlKey && !event.metaKey) { panBy(-event.deltaX, -event.deltaY); return }
    const delta = Math.max(-MOST_WHEEL, Math.min(MOST_WHEEL, event.deltaY))
    draw(zoomPictureBlock(view.current, view.current.scale * Math.exp(-delta * 0.01), inRoomOf(element, event), size.picture, size.room))
  }

  // Safari sends a trackpad's pinch as events of its own. Fingers on the glass send them too: those are the pointers'.
  let gestureFrom = 1
  const onGesture = (event: Event) => {
    event.preventDefault()
    const gesture = event as Event & { scale: number; clientX: number; clientY: number }
    const size = sizes.current
    if (!size || fingers.count() > 0) return
    if (event.type === 'gesturestart') { gestureFrom = view.current.scale; return }
    draw(zoomPictureBlock(view.current, gestureFrom * gesture.scale, inRoomOf(element, gesture), size.picture, size.room))
  }

  return [['wheel', onWheel], ['gesturestart', onGesture], ['gesturechange', onGesture]]
}

export function usePictureZoomBlock({ starts = 'whole', onSwipe }: {
  starts?: PictureStartBlock
  /** A finger drew a fitted picture aside: 1 to the later one, -1 to the earlier. False when there is none. */
  onSwipe?: (by: 1 | -1) => boolean
} = {}): PictureZoomBlock {
  const { room, picture, view, sizes, isAsOpened, shown, draw, fit, zoomTo, panBy } = usePictureView(starts)
  const moved = useRef(false)
  const swipe = useRef(onSwipe)
  swipe.current = onSwipe
  const [isStill, setStill] = useState(false)
  useLayoutEffect(() => setStill(!!room.current?.closest('[data-canvas-tile]')), [room])

  useEffect(() => {
    const element = room.current
    if (!element || isStill) return
    const held: HeldPictureBlock = { view, sizes, isAsOpened, moved, swipe, draw, fit, zoomTo, panBy }
    const fingers = hearPointers(element, held)
    const heard = [...hearTrackpad(element, held, fingers), ...fingers.heard]
    for (const [type, listener] of heard) element.addEventListener(type, listener as EventListener, { passive: false })
    return () => {
      fingers.stopGlide()
      for (const [type, listener] of heard) element.removeEventListener(type, listener as EventListener)
    }
  }, [draw, fit, isAsOpened, isStill, panBy, room, sizes, view, zoomTo])

  const larger = useCallback(() => zoomTo(view.current.scale * STEP), [view, zoomTo])
  const smaller = useCallback(() => zoomTo(view.current.scale / STEP), [view, zoomTo])
  const onKey = useCallback((event: KeyboardEvent) => {
    if (isStill || event.altKey) return false
    // The PDF reader's keys (usePdfKeysBlock), and Preview's.
    const keys: Record<string, () => void> = event.metaKey || event.ctrlKey
      ? { '=': larger, '+': larger, '-': smaller, 0: () => zoomTo(1), 9: () => fit() }
      : {
          ArrowUp: () => panBy(0, KEY_PAN, true),
          ArrowDown: () => panBy(0, -KEY_PAN, true),
          ArrowLeft: () => panBy(KEY_PAN, 0, true),
          ArrowRight: () => panBy(-KEY_PAN, 0, true),
        }
    const act = keys[event.key]
    if (!act) return false
    event.preventDefault()
    event.stopPropagation()
    act()
    return true
  }, [fit, isStill, larger, panBy, smaller, zoomTo])

  return { room, picture, isStill, ...shown, larger, smaller, fit: useCallback(() => fit(), [fit]), onKey, wasMoved: useCallback(() => moved.current, []) }
}
