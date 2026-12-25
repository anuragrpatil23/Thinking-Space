import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { ChartScaleBlock } from '@/services/lego_blocks/units/chartScaleBlock'

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))

/** Where the pointer or the keys are: a place, and the line nearest to it. */
export interface SciencePointerNowBlock { at: number; line: number | null }

/**
 * What the pointer, the keys and the wheel do on a chart along something that
 * goes on, steps or days: read a place, drag over a stretch, zoom with a pinch,
 * press a point. A finger reads sideways and does not drag.
 */
export function useSciencePointerBlock({ x, area: { left, right, top, bottom }, places, from, to, lines, heightOf, sees = Infinity, whole, ends, view, onView, canZoom, least = 8, onPress }: {
  x: ChartScaleBlock
  area: { left: number; right: number; top: number; bottom: number }
  /** What can be read, along the bottom; of it, the first and last place in view. */
  places: readonly number[]
  from: number
  to: number
  /** The lines that can be read, and how high one stands at a place: null where it has nothing. */
  lines: readonly number[]
  heightOf: (line: number, at: number) => number | null
  /** How near a line has to be to be the one that is read. */
  sees?: number
  /** The whole of the bottom axis, and what of it is in view. */
  whole: readonly [number, number]
  ends: readonly [number, number]
  view: readonly [number, number] | null
  onView: (view: readonly [number, number] | null) => void
  canZoom: boolean
  /** How many places stay in view at least. */
  least?: number
  /** A press that was no drag. */
  onPress?: (at: number, line: number | null) => void
}) {
  const [focus, setFocus] = useState<number | null>(null)
  const [now, setNow] = useState<SciencePointerNowBlock | null>(null)
  const [part, setPart] = useState<readonly [number, number] | null>(null)
  const down = useRef<{ x: number; moved: boolean } | null>(null)
  const isSliding = x.target !== undefined

  const near = (px: number) => {
    // The places stand in order: halved each time, since this runs on every move over years of days
    let [low, high] = [from, to]
    while (high - low > 1) { const middle = (low + high) >> 1; if (x(places[middle]) <= px) low = middle; else high = middle }
    return high > low && Math.abs(x(places[high]) - px) < Math.abs(x(places[low]) - px) ? high : low
  }
  const nearest = (at: number, py: number) => {
    let best: number | null = null
    let away = sees
    for (const one of lines) {
      const height = heightOf(one, at)
      const gap = height === null ? Infinity : Math.abs(height - py)
      if (gap < away) { away = gap; best = one }
    }
    return best
  }
  const readAt = (event: PointerEvent<SVGSVGElement>) => { const box = event.currentTarget.getBoundingClientRect(); return [event.clientX - box.left, event.clientY - box.top] }
  const isInside = (px: number, py: number) => places.length > 0 && px >= left - 4 && px <= right + 8 && py >= top - 16 && py <= bottom + 2
  const read = (px: number, py: number) => {
    if (!isInside(px, py) || isSliding) { if (now) setNow(null); return }
    const at = near(px)
    const line = focus ?? nearest(at, py)
    if (now?.at !== at || now.line !== line) setNow({ at, line })
  }

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const [px, py] = readAt(event)
    if (down.current && (down.current.moved || Math.abs(px - down.current.x) > 4) && event.pointerType !== 'touch') {
      down.current.moved = true
      const [a, b] = [near(Math.min(px, down.current.x)), near(Math.max(px, down.current.x))]
      setNow(null)
      if (a !== b) setPart([places[a], places[b]])
      return
    }
    read(px, py)
  }
  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    const [px, py] = readAt(event)
    if (event.button || !isInside(px, py)) return
    down.current = { x: px, moved: false }
    if (event.pointerType === 'touch') read(px, py)
    else event.currentTarget.setPointerCapture?.(event.pointerId)
  }
  const onPointerUp = (event: PointerEvent<SVGSVGElement>) => {
    const was = down.current
    down.current = null
    if (!was || was.moved) return
    if (part) { setPart(null); return }
    const [px, py] = readAt(event)
    onPress?.(near(px), nearest(near(px), py))
  }

  // Listened to by hand: a page that zooms as well has to be told not to, which React's own listener cannot.
  const [picture, setPicture] = useState<SVGSVGElement | null>(null)
  const pinch = useRef<(event: globalThis.WheelEvent) => void>(() => {})
  pinch.current = (event) => {
    if (!picture || !(event.ctrlKey || event.metaKey) || !canZoom) return
    event.preventDefault()
    const at = x.back(event.clientX - picture.getBoundingClientRect().left)
    const by = Math.exp(event.deltaY * 0.006)
    const [into, out] = x.isLog ? [Math.log10, (value: number) => 10 ** value] : [(value: number) => value, (value: number) => value]
    const [low, high] = [Math.max(whole[0], out(into(at) - (into(at) - into(ends[0])) * by)), Math.min(whole[1], out(into(at) + (into(ends[1]) - into(at)) * by))]
    if (places.filter(one => one >= low && one <= high).length < least) return
    onView(low <= whole[0] && high >= whole[1] ? null : [low, high])
  }
  useEffect(() => {
    if (!picture) return
    const turn = (event: globalThis.WheelEvent) => pinch.current(event)
    picture.addEventListener('wheel', turn, { passive: false })
    return () => picture.removeEventListener('wheel', turn)
  }, [picture])

  /** Out of the last thing first: a stretch, a name, a zoom, a reading. */
  const back = () => {
    if (part) setPart(null)
    else if (focus !== null) setFocus(null)
    else if (view) onView(null)
    else if (now) setNow(null)
    else return false
    return true
  }
  const onKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    if (event.key === 'Escape') { if (back()) event.stopPropagation(); return }
    if (event.target !== event.currentTarget || places.length === 0) return
    if (event.key === 'Enter' && now) { onPress?.(now.at, now.line); return }
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    const turn = { ArrowUp: -1, ArrowDown: 1 }[event.key]
    if (step === undefined && turn === undefined) return
    event.preventDefault()
    // With Shift a tenth of the way, so that years of days can be walked.
    const at = now ? clamp(now.at + (step ?? 0) * (event.shiftKey ? Math.max(10, Math.round((to - from) / 10)) : 1), from, to) : step === 1 ? from : clamp(to + (step ?? 0), from, to)
    const heights = lines.flatMap((line) => { const height = heightOf(line, at); return height === null ? [] : [{ line, height }] }).sort((a, b) => a.height - b.height)
    const own = heights.findIndex(one => one.line === now?.line)
    setNow({ at, line: heights.length ? heights[clamp(Math.max(0, own) + (turn ?? 0), 0, heights.length - 1)].line : null })
  }
  const inView = part && part[0] >= ends[0] && part[1] <= ends[1] ? part : null
  return {
    focus,
    setFocus,
    /** What is read now; nothing while the lines slide, or when it has left the picture. */
    now: now && now.at >= from && now.at <= to && !isSliding ? now : null,
    clearNow: useCallback(() => setNow(null), []),
    part: inView,
    clearPart: () => setPart(null),
    stretch: inView && [near(x(inView[0])), near(x(inView[1]))],
    on: { ref: setPicture, onPointerMove, onPointerDown, onPointerUp, onPointerCancel: () => { down.current = null; setNow(null) }, onKeyDown, onPointerLeave: () => setNow(null), onBlur: () => setNow(null), onDoubleClick: () => { if (view) onView(null) } },
  }
}
