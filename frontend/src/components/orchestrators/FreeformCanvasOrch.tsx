import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { cn } from '@/lib/utils'
import { Grip, Minimize2, Minus, Plus } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { BOARD_CENTRE_EVENT_BLOCK } from '@/components/lego_blocks/units/ui/boardCentreBlock'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'

// A board as a canvas, the way Freeform shows one: the board itself is the canvas.
// (First built for F9's gap records; nothing in it is about gaps.)
// It opens at full size, the board's top left in line with the text above; drags to move, and pinches (or
// ctrl-scrolls) to zoom around the pointer; a plain scroll moves it too. The
// dots, when on, are drawn on the canvas and move and scale with the board,
// so the board reads as one sheet with no frame around it.
//
// By hand (a finger or the Pencil) it works as a trackpad does on the desktop:
// one finger moves the board from anywhere on it, cards included — a card is
// still tapped, since the board is only taken hold of once the finger travels;
// two fingers pinch around the point between them and move it at the same
// time; a flick keeps going and slows. A mouse still cannot drag from a card,
// which it clicks.

// Far enough out to see a whole board of idea trees at once.
const MIN_SCALE = 0.05
const MAX_SCALE = 2
// How far the board may be pulled past an edge, in screen pixels.
const SLACK = 160

type ViewBlock = { x: number; y: number; scale: number }
// Where the board starts: in line with the text above the canvas, which sits
// inside the page's padding (4.5rem, or 5.5rem on wide windows).
function startViewBlock(): ViewBlock {
  const wide = typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches
  return { x: wide ? 88 : 72, y: 0, scale: 1 }
}

// Where a board that is the page starts: a little in from the left and the bar.
const FILL_START_X = 32
const FILL_START_Y = 8
// In a side panel the board opens as wide as the panel, unless that makes it too small to read.
const PANEL_MARGIN = 24
const PANEL_MIN_SCALE = 0.6

type MapBoxBlock = { x: number; y: number; w: number; h: number; color: string }

/**
 * The movable area (the world) is always a square, as wide and as tall as the
 * board's longer side, with the board centred in it. The map draws this square,
 * so it shows the board's real shape and where the view is.
 */
type WorldBlock = { side: number; ox: number; oy: number }
function worldOfBlock(content: HTMLElement): WorldBlock {
  const w = content.offsetWidth
  const h = content.offsetHeight
  const side = Math.max(w, h, 1)
  return { side, ox: (side - w) / 2, oy: (side - h) / 2 }
}

const MAP_MAX_W = 160
const MAP_MAX_H = 160

// The coloured notes on the board, as boxes in board coordinates, for the map.
function readMapBoxesBlock(content: HTMLElement, scale: number): MapBoxBlock[] {
  const origin = content.getBoundingClientRect()
  const boxes: MapBoxBlock[] = []
  for (const el of Array.from(content.querySelectorAll<HTMLElement>('section, span, div'))) {
    const bg = getComputedStyle(el).backgroundColor
    if (!bg || bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)' || bg === 'rgb(255, 255, 255)') continue
    const r = el.getBoundingClientRect()
    if (r.width * r.height < 400 * scale * scale) continue
    boxes.push({ x: (r.left - origin.left) / scale, y: (r.top - origin.top) / scale, w: r.width / scale, h: r.height / scale, color: bg })
    if (boxes.length >= 400) break
  }
  return boxes
}

const INTERACTIVE_SELECTOR = 'button, a, input, textarea, select, label, [contenteditable="true"], [role="button"]'
// Where a finger is writing, not moving the board.
const TEXT_ENTRY_SELECTOR = 'input, textarea, select, [contenteditable="true"]'
// How far a pointer travels before the board is taken hold of.
const HOLD_PX_MOUSE = 4
const HOLD_PX_HAND = 8
// A flick: the share of its speed the board keeps each millisecond, the speed
// (px/ms) under which it is not a flick or has stopped, and how long a finger
// may rest before lifting and still count as flicking.
const GLIDE_KEEP_PER_MS = 0.9965
const GLIDE_MIN_SPEED = 0.03
const GLIDE_START_SPEED = 0.2
const GLIDE_REST_MS = 90
// After the board was moved, the click the lift would send to a card is dropped.
const CLICK_QUIET_MS = 350
// How long after the last move the board counts as still moving: while it
// moves it is one picture slid and scaled by the compositor, and once it
// settles it is drawn again, sharp, at the scale it came to rest at.
const SETTLE_MS = 160
// How long the board's size must hold still before the map's boxes are read
// again (reading them walks every box on the board).
const MAP_READ_MS = 250

export default function FreeformCanvasOrch({
  dots,
  onDotsChange,
  fill = false,
  bare = false,
  inPanel = false,
  children,
}: {
  /** The board is the page: the canvas fills the area it is given, and the
   *  board opens centred in it (or at its left edge, when wider than the view). */
  fill?: boolean
  /** No sheet of its own: the board sits on the page's background (until it is made full screen). */
  bare?: boolean
  /** The page stands in a side panel: the board opens fitted to its width (up to
   *  the furthest `data-board-reads`, when wider things than the text stand on the board) and follows it until it is
   *  moved by hand; the map shows only beside the board, never over it; no full screen (the panel has
   *  "Open full page"). */
  inPanel?: boolean
  dots: boolean
  /** When the page keeps its own dots setting; otherwise the canvas keeps one. */
  onDotsChange?: (next: boolean) => void
  children: ReactNode
}) {
  // Dots on or off, and full screen: always in the corner control.
  const [ownDots, setOwnDots] = useState(dots)
  const dotsOn = onDotsChange ? dots : ownDots
  const toggleDots = () => (onDotsChange ? onDotsChange(!dots) : setOwnDots((v) => !v))
  const [expanded, setExpanded] = useState(false)
  // Deaf to keys while its place is hidden behind another (the shell keeps places mounted).
  const shownRef = useRouteActivityListenerBlock(() => {})
  useEffect(() => {
    if (!expanded) return
    const onKey = (e: KeyboardEvent) => { if (!shownRef.current) return; if (e.key === 'Escape') setExpanded(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [expanded, shownRef])
  const [byHandScreen] = useState(() => {
    try { return window.matchMedia('(pointer: coarse)').matches } catch { return false }
  })
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const contentRef = useRef<HTMLDivElement | null>(null)
  const [view, setViewState] = useState<ViewBlock>(() => startViewBlock())
  // The view as it is now. Every move writes here at once, and the page is
  // told at most once a frame: a trackpad sends more events than the screen
  // draws, and each told change redraws the canvas's controls and map.
  const viewRef = useRef(view)
  const viewFrame = useRef<number | null>(null)
  // While the board moves it is its own layer and the cards do not answer
  // the pointer, so a pan only slides a picture instead of redrawing every
  // card and its hover. Not on touch screens: on the iPad a whole board as
  // one layer is memory WebKit may kill the page for (docs/contracts/IOS-MEMORY.md).
  const [moving, setMoving] = useState(false)
  const movingRef = useRef(false)
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // `still`: the board is placed, not moved by the person (it opened, or it
  // grew), so it is told now and the cards keep answering the pointer.
  const movedByHand = useRef(false)
  const setView = useCallback((next: ViewBlock | ((prev: ViewBlock) => ViewBlock), still = false) => {
    if (!still) movedByHand.current = true
    viewRef.current = typeof next === 'function' ? next(viewRef.current) : next
    if (still) {
      setViewState(viewRef.current)
      return
    }
    if (viewFrame.current === null) {
      viewFrame.current = requestAnimationFrame(() => {
        viewFrame.current = null
        setViewState(viewRef.current)
      })
    }
    if (!movingRef.current) {
      movingRef.current = true
      setMoving(true)
    }
    if (settleTimer.current !== null) clearTimeout(settleTimer.current)
    settleTimer.current = setTimeout(() => {
      settleTimer.current = null
      movingRef.current = false
      setMoving(false)
    }, SETTLE_MS)
  }, [])
  useEffect(() => () => {
    if (viewFrame.current !== null) cancelAnimationFrame(viewFrame.current)
    if (settleTimer.current !== null) clearTimeout(settleTimer.current)
  }, [])
  const drag = useRef<{ id: number; startX: number; startY: number; from: ViewBlock; held: boolean } | null>(null)
  // Every pointer down on the canvas; two of them are a pinch.
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ dist: number; midX: number; midY: number; left: number; top: number; from: ViewBlock } | null>(null)
  // The moving finger's recent speed, for the flick when it lifts.
  const track = useRef({ x: 0, y: 0, t: 0, vx: 0, vy: 0 })
  const glide = useRef<number | null>(null)
  const quietUntil = useRef(0)
  const stopGlide = useCallback(() => {
    if (glide.current !== null) cancelAnimationFrame(glide.current)
    glide.current = null
  }, [])
  useEffect(() => stopGlide, [stopGlide])
  const [board, setBoard] = useState({ side: 0, ox: 0, oy: 0, viewW: 0, viewH: 0, contentW: 0 })
  // The view the canvas opens on: the board's top left in line with the text
  // above, at full size, wherever the board sits in the square.
  const startFor = useCallback((world: WorldBlock, viewW: number, contentW: number): ViewBlock => {
    if (inPanel && contentW > 0) {
      const fit = Math.min(1, (viewW - 2 * PANEL_MARGIN) / contentW)
      const scale = fit < PANEL_MIN_SCALE ? 1 : fit
      return { scale, x: Math.max(PANEL_MARGIN, Math.round((viewW - contentW * scale) / 2)) - world.ox * scale, y: FILL_START_Y - world.oy * scale }
    }
    const s0 = fill
      ? { x: Math.max(FILL_START_X, Math.round((viewW - contentW) / 2)), y: FILL_START_Y }
      : startViewBlock()
    return { scale: 1, x: s0.x - world.ox, y: s0.y - world.oy }
  }, [fill, inPanel])
  const widthToFit = useCallback((content: HTMLElement): number => {
    if (!inPanel) return content.offsetWidth
    const box = content.getBoundingClientRect()
    const drawn = box.width / content.offsetWidth || 1
    const ends = [...content.querySelectorAll('[data-board-reads]')].map((el) => (el.getBoundingClientRect().right - box.left) / drawn)
    return ends.length > 0 ? Math.min(content.offsetWidth, Math.ceil(Math.max(...ends))) : content.offsetWidth
  }, [inPanel])
  const placed = useRef(false)
  const worldRef = useRef<WorldBlock | null>(null)
  const [mapBoxes, setMapBoxes] = useState<MapBoxBlock[]>([])
  // The visible area's size, kept so a move need not ask the page for it.
  const viewSizeRef = useRef({ w: 0, h: 0 })

  // Measure the board and the visible area whenever either changes size
  // (positions load in, the window resizes); the map's boxes are read again
  // only once the board's size has held still for a moment, and never for
  // the window alone (they are in board coordinates).
  useEffect(() => {
    const viewport = viewportRef.current
    const content = contentRef.current
    if (!viewport || !content || typeof ResizeObserver === 'undefined') return
    let mapTimer: ReturnType<typeof setTimeout> | null = null
    let lastContent = { w: -1, h: -1 }
    const readMap = () => {
      mapTimer = null
      const world = worldRef.current ?? worldOfBlock(content)
      setMapBoxes(readMapBoxesBlock(content, viewRef.current.scale).map((b) => ({ ...b, x: b.x + world.ox, y: b.y + world.oy })))
    }
    const measure = () => {
      const world = worldOfBlock(content)
      viewSizeRef.current = { w: viewport.clientWidth, h: viewport.clientHeight }
      setBoard({ ...world, viewW: viewport.clientWidth, viewH: viewport.clientHeight, contentW: widthToFit(content) })
      if (content.offsetWidth !== lastContent.w || content.offsetHeight !== lastContent.h) {
        const first = lastContent.w < 0
        lastContent = { w: content.offsetWidth, h: content.offsetHeight }
        if (mapTimer !== null) clearTimeout(mapTimer)
        mapTimer = first ? null : setTimeout(readMap, MAP_READ_MS)
        if (first) {
          worldRef.current = world
          readMap()
        }
      }
      if (!placed.current && content.offsetWidth > 0) {
        placed.current = true
        setView(startFor(world, viewport.clientWidth, widthToFit(content)), true)
      } else if (inPanel && placed.current && !movedByHand.current) {
        setView(startFor(world, viewport.clientWidth, widthToFit(content)), true)
      } else if (placed.current) {
        // The board grew or shrank (positions loaded in), so its place in the
        // square moved; move the view with it so the board stays put on screen.
        const prev = worldRef.current
        if (prev && (prev.ox !== world.ox || prev.oy !== world.oy)) {
          setView((v) => ({ ...v, x: v.x - (world.ox - prev.ox) * v.scale, y: v.y - (world.oy - prev.oy) * v.scale }), true)
        }
      }
      worldRef.current = world
    }
    const observer = new ResizeObserver(measure)
    observer.observe(viewport)
    observer.observe(content)
    measure()
    return () => {
      observer.disconnect()
      if (mapTimer !== null) clearTimeout(mapTimer)
    }
  }, [startFor, setView, inPanel, widthToFit])

  // Keep the board from being lost off screen: some of it always stays in view.
  // Read from what the last measure kept, not from the page: asking the page
  // for a size on every move can make it lay the whole board out again.
  const clamp = useCallback((next: ViewBlock): ViewBlock => {
    const world = worldRef.current
    if (!world) return next
    // The space you can move in is the square world.
    const side = world.side * next.scale
    const w = side
    const h = side
    const minX = Math.min(0, viewSizeRef.current.w - w) - SLACK
    const minY = Math.min(0, viewSizeRef.current.h - h) - SLACK
    return {
      scale: next.scale,
      x: Math.min(SLACK, Math.max(minX, next.x)),
      y: Math.min(SLACK, Math.max(minY, next.y)),
    }
  }, [])

  const zoomAt = useCallback((factor: number, screenX: number, screenY: number) => {
    setView((prev) => {
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, prev.scale * factor))
      const k = scale / prev.scale
      return clamp({ scale, x: screenX - (screenX - prev.x) * k, y: screenY - (screenY - prev.y) * k })
    })
  }, [clamp, setView])

  // A box asked to be in the middle (centreOnBoardBlock): the board moves by the box's distance from the view's middle, at any zoom.
  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const onCentre = (e: Event) => {
      if (!(e.target instanceof Element)) return
      e.preventDefault()
      stopGlide()
      movedByHand.current = true
      const view = el.getBoundingClientRect()
      const box = e.target.getBoundingClientRect()
      const dx = view.left + view.width / 2 - (box.left + box.width / 2)
      const dy = view.top + view.height / 2 - (box.top + box.height / 2)
      setView((prev) => clamp({ ...prev, x: prev.x + dx, y: prev.y + dy }), true)
    }
    el.addEventListener(BOARD_CENTRE_EVENT_BLOCK, onCentre)
    return () => el.removeEventListener(BOARD_CENTRE_EVENT_BLOCK, onCentre)
  }, [clamp, setView, stopGlide])

  // Wheel has to be a non-passive listener so the page does not scroll too.
  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      stopGlide()
      const rect = el.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey) {
        zoomAt(Math.exp(-e.deltaY * 0.01), e.clientX - rect.left, e.clientY - rect.top)
      } else {
        setView((prev) => clamp({ ...prev, x: prev.x - e.deltaX, y: prev.y - e.deltaY }))
      }
    }
    // A trackpad pinch on the iPad arrives as Safari's gesture events, not as
    // a ctrl-scroll. Fingers on the glass send them too, and those are the
    // pointers' to handle.
    let gestureFrom: ViewBlock | null = null
    const onGestureStart = (e: Event) => {
      e.preventDefault()
      gestureFrom = pointers.current.size > 0 ? null : viewRef.current
    }
    const onGestureChange = (e: Event) => {
      e.preventDefault()
      if (!gestureFrom || pointers.current.size > 0) return
      const from = gestureFrom
      const g = e as Event & { scale?: number; clientX?: number; clientY?: number }
      const rect = el.getBoundingClientRect()
      const sx = (g.clientX ?? rect.left + rect.width / 2) - rect.left
      const sy = (g.clientY ?? rect.top + rect.height / 2) - rect.top
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, from.scale * (g.scale ?? 1)))
      const k = scale / from.scale
      setView(clamp({ scale, x: sx - (sx - from.x) * k, y: sy - (sy - from.y) * k }))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('gesturestart', onGestureStart)
    el.addEventListener('gesturechange', onGestureChange)
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('gesturestart', onGestureStart)
      el.removeEventListener('gesturechange', onGestureChange)
    }
  }, [clamp, zoomAt, stopGlide, setView])

  const startPinch = (el: HTMLDivElement) => {
    const [a, b] = [...pointers.current.values()]
    if (!a || !b) return
    const rect = el.getBoundingClientRect()
    pinch.current = {
      dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      midX: (a.x + b.x) / 2 - rect.left,
      midY: (a.y + b.y) / 2 - rect.top,
      left: rect.left,
      top: rect.top,
      from: viewRef.current,
    }
    drag.current = null
    for (const id of pointers.current.keys()) {
      try { el.setPointerCapture(id) } catch { /* the pointer is already gone */ }
    }
  }
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const byHand = e.pointerType !== 'mouse'
    if (!byHand && e.button !== 0) return
    if ((e.target as HTMLElement).closest(byHand ? TEXT_ENTRY_SELECTOR : INTERACTIVE_SELECTOR)) return
    stopGlide()
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2) {
      startPinch(e.currentTarget)
      return
    }
    if (pointers.current.size > 2) return
    // The pointer is taken hold of only once it moves: a click or a double-click
    // on a box (to write in it) has to reach the box, not the canvas.
    drag.current = { id: e.pointerId, startX: e.clientX, startY: e.clientY, from: viewRef.current, held: false }
    track.current = { x: e.clientX, y: e.clientY, t: e.timeStamp, vx: 0, vy: 0 }
  }
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const p = pinch.current
    if (p) {
      const [a, b] = [...pointers.current.values()]
      if (!a || !b) return
      // Zoom around the point the fingers started on, and carry the board
      // with them as that point moves.
      const midX = (a.x + b.x) / 2 - p.left
      const midY = (a.y + b.y) / 2 - p.top
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, p.from.scale * (Math.hypot(a.x - b.x, a.y - b.y) / p.dist)))
      const k = scale / p.from.scale
      setView(clamp({
        scale,
        x: p.midX - (p.midX - p.from.x) * k + (midX - p.midX),
        y: p.midY - (p.midY - p.from.y) * k + (midY - p.midY),
      }))
      return
    }
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    if (!d.held) {
      const hold = e.pointerType === 'mouse' ? HOLD_PX_MOUSE : HOLD_PX_HAND
      if (Math.abs(e.clientX - d.startX) + Math.abs(e.clientY - d.startY) < hold) return
      d.held = true
      try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* the pointer is already gone */ }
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
    setView(clamp({ ...d.from, x: d.from.x + e.clientX - d.startX, y: d.from.y + e.clientY - d.startY }))
  }
  const startGlide = (vx0: number, vy0: number) => {
    let vx = vx0
    let vy = vy0
    let last = performance.now()
    const step = (now: number) => {
      const dt = Math.min(34, now - last)
      last = now
      const keep = Math.pow(GLIDE_KEEP_PER_MS, dt)
      vx *= keep
      vy *= keep
      if (Math.hypot(vx, vy) < GLIDE_MIN_SPEED) { glide.current = null; return }
      setView((prev) => clamp({ ...prev, x: prev.x + vx * dt, y: prev.y + vy * dt }))
      glide.current = requestAnimationFrame(step)
    }
    glide.current = requestAnimationFrame(step)
  }
  const endDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.delete(e.pointerId)) return
    if (pinch.current) {
      if (pointers.current.size >= 2) return
      pinch.current = null
      quietUntil.current = performance.now() + CLICK_QUIET_MS
      // The finger still down goes on moving the board from where it is.
      const rest = [...pointers.current.entries()][0]
      if (rest) {
        drag.current = { id: rest[0], startX: rest[1].x, startY: rest[1].y, from: viewRef.current, held: true }
        track.current = { x: rest[1].x, y: rest[1].y, t: e.timeStamp, vx: 0, vy: 0 }
      }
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
    if (flicked) startGlide(vx, vy)
  }

  const zoomButton = (factor: number) => {
    const el = viewportRef.current
    zoomAt(factor, el ? el.clientWidth / 2 : 0, el ? el.clientHeight / 2 : 0)
  }

  // The map: the whole board shrunk into the corner, the visible area outlined.
  const start = startFor(board, board.viewW, board.contentW)
  const mapHasRoom = !inPanel || (board.viewW - board.contentW * start.scale) / 2 > MAP_MAX_W + 32
  const mapScale = board.side && mapHasRoom ? Math.min(MAP_MAX_W, MAP_MAX_H) / board.side : 0
  const mapDrag = useRef<number | null>(null)
  const moveToMapPoint = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!mapScale) return
    const r = e.currentTarget.getBoundingClientRect()
    const bx = (e.clientX - r.left) / mapScale
    const by = (e.clientY - r.top) / mapScale
    setView((prev) => clamp({ ...prev, x: board.viewW / 2 - bx * prev.scale, y: board.viewH / 2 - by * prev.scale }))
  }
  // The boxes change only when the board does, not on every move.
  const mapBoxEls = useMemo(() => mapBoxes.map((b, i) => (
    <div
      key={i}
      className="absolute"
      style={{ left: b.x * mapScale, top: b.y * mapScale, width: Math.max(1, b.w * mapScale), height: Math.max(1, b.h * mapScale), background: b.color }}
    />
  )), [mapBoxes, mapScale])
  // The view's outline on the map: the part of the square that is on screen.
  const mapView = (() => {
    if (!mapScale) return null
    const vl = -view.x / view.scale
    const vt = -view.y / view.scale
    const vr = vl + board.viewW / view.scale
    const vb = vt + board.viewH / view.scale
    const l = Math.min(board.side, Math.max(0, vl))
    const t = Math.min(board.side, Math.max(0, vt))
    return {
      left: l * mapScale,
      top: t * mapScale,
      width: Math.max(0, Math.min(board.side, vr) - l) * mapScale,
      height: Math.max(0, Math.min(board.side, vb) - t) * mapScale,
    }
  })()

  // Freeform's dots (measured off the 2025 board at 18%, 50% and 100%): a
  // light grey grid 26 points apart that belongs to the board, so it grows and
  // shrinks with the zoom instead of holding one spacing on screen. Zoomed out
  // the dots get smaller and fainter and turn into a soft texture; only far
  // out, where they would touch, does every other row and column drop out.
  let gridSize = 26 * view.scale
  while (gridSize < 4.5) gridSize *= 2
  const dotGrow = Math.min(1, Math.max(0, (gridSize - 5) / 15))
  // Small and sharp-edged: a soft edge makes each dot read bigger and greyer than it is.
  const dotRadius = 0.45 + 0.27 * dotGrow
  const dotAlpha = 0.13 + 0.09 * dotGrow
  const dotStyle = dotsOn
    ? {
        backgroundImage: `radial-gradient(circle, rgba(0,0,0,${dotAlpha.toFixed(3)}) ${dotRadius.toFixed(2)}px, transparent ${(dotRadius + 0.28).toFixed(2)}px)`,
        backgroundSize: `${gridSize}px ${gridSize}px`,
        backgroundPosition: `${view.x}px ${view.y}px`,
      }
    : undefined

  return (
    <div
      ref={viewportRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onClickCapture={(e) => {
        // The lift that ends a move is not a tap on the card under it.
        if (performance.now() < quietUntil.current) { e.stopPropagation(); e.preventDefault() }
      }}
      className={cn(
        'cursor-grab touch-none overflow-hidden active:cursor-grabbing',
        bare && !expanded ? 'bg-transparent' : 'bg-sheet',
        // By hand a drag moves the board; it must not also start selecting
        // text or raise the long-press menu.
        byHandScreen && 'select-none [-webkit-touch-callout:none]',
        // Full screen fills the app window; Esc or the button brings it back.
        expanded ? 'fixed inset-0 z-[60]' : fill ? 'relative h-full' : 'relative h-[calc(100vh-7rem)] min-h-[640px]',
      )}
    >
      {/* The dots on a sheet of their own under the board: moving them redraws only them, not the cards. */}
      {dotStyle && <div aria-hidden style={dotStyle} className="pointer-events-none absolute inset-0" />}
      {/* The square world, moved and scaled as one; the board sits centred in it */}
      <div
        style={{
          transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
          transformOrigin: '0 0',
          width: board.side || undefined,
          height: board.side || undefined,
          willChange: moving && !byHandScreen ? 'transform' : undefined,
        }}
        className="absolute left-0 top-0"
      >
        <div
          ref={contentRef}
          style={{ position: 'absolute', left: board.ox, top: board.oy, width: 'max-content', pointerEvents: moving && !byHandScreen ? 'none' : undefined }}
          className="cursor-default"
        >
          {children}
        </div>
      </div>

      {mapScale > 0 && mapView && (
        <div
          style={{ width: board.side * mapScale + 12, height: board.side * mapScale + 12 }}
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute bottom-16 right-4 overflow-hidden rounded-lg border border-border bg-card/95 p-1.5 shadow-sm backdrop-blur"
        >
          <div
            role="presentation"
            title="The whole board. Click or drag to move."
            onPointerDown={(e) => { e.stopPropagation(); mapDrag.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); moveToMapPoint(e) }}
            onPointerMove={(e) => { if (mapDrag.current === e.pointerId) moveToMapPoint(e) }}
            onPointerUp={() => { mapDrag.current = null }}
            onPointerCancel={() => { mapDrag.current = null }}
            className="relative"
            style={{ width: board.side * mapScale, height: board.side * mapScale }}
          >
            {mapBoxEls}
            <div
              className="absolute rounded-[2px] border border-foreground/65 bg-foreground/5"
              style={{
                left: mapView.left,
                top: mapView.top,
                width: mapView.width,
                height: mapView.height,
              }}
            />
          </div>
        </div>
      )}

      <div onPointerDown={(e) => e.stopPropagation()} className="absolute bottom-4 right-4 flex items-center gap-1 rounded-full border border-border bg-card/90 px-1.5 py-1 text-label text-muted-foreground shadow-sm backdrop-blur">
        <IconButtonBlock size="sm" icon={Grip} label={dotsOn ? 'Dots off' : 'Dots on'} on={dotsOn} onClick={toggleDots} />
        <span className="mx-0.5 h-4 w-px bg-border" />
        <IconButtonBlock size="sm" icon={Minus} label="Zoom out" onClick={() => zoomButton(1 / 1.2)} />
        <Button type="button" variant="outline" size="sm" className="min-w-[4rem] tabular-nums" onClick={() => { setView(start); movedByHand.current = false }} title={start.scale === 1 ? 'Back to full size' : 'Back to the whole width'}>{Math.round(view.scale * 100)}%</Button>
        <IconButtonBlock size="sm" icon={Plus} label="Zoom in" onClick={() => zoomButton(1.2)} />
        {!inPanel && <span className="mx-0.5 h-4 w-px bg-border" />}
        {!inPanel && <IconButtonBlock size="sm" icon={expanded ? Minimize2 : APP_ICONS.expand} label={expanded ? 'Exit full screen (Esc)' : 'Full screen'} onClick={() => setExpanded((v) => !v)} />}
      </div>
    </div>
  )
}
