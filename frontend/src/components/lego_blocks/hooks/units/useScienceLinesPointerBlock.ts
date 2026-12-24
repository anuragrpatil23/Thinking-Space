import { useRef, useState, type KeyboardEvent, type PointerEvent, type WheelEvent } from 'react'
import type { ScienceLinesNowBlock, ScienceLinesPlotBlock } from '@/components/lego_blocks/units/ui/ScienceLinesPartsBlock'
import type { ScienceLinesBlock } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'

const SEES = 26
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))

/**
 * What the pointer, the keys and the wheel do on a chart of lines: read a
 * place, drag over a stretch, zoom with a pinch, press a point.
 */
export function useScienceLinesPointerBlock({ plot, props, whole, ends, isLog, view, onView }: {
  plot: ScienceLinesPlotBlock
  props: ScienceLinesBlock
  /** The whole of the bottom axis, and what of it is in view. */
  whole: readonly [number, number]
  ends: readonly [number, number]
  isLog: boolean
  view: readonly [number, number] | null
  onView: (view: readonly [number, number] | null) => void
}) {
  const { lines, drawn, shown, places, from, to, x, y, left, right, top, bottom } = plot
  const [focus, setFocus] = useState<number | null>(null)
  const [now, setNow] = useState<ScienceLinesNowBlock | null>(null)
  const [part, setPart] = useState<readonly [number, number] | null>(null)
  const down = useRef<{ x: number; moved: boolean } | null>(null)
  const isSliding = x.target !== undefined

  const near = (px: number) => {
    let best = from
    for (let at = from; at <= to; at += 1) if (Math.abs(x(places[at]) - px) < Math.abs(x(places[best]) - px)) best = at
    return best
  }
  const nearest = (at: number, py: number) => {
    let best: number | null = null
    let away = SEES
    for (const one of shown) {
      const amount = drawn[one].amounts[at]
      const gap = amount ? Math.abs(y(amount.value) - py) : Infinity
      if (gap < away) { away = gap; best = one }
    }
    return best
  }
  const readAt = (event: PointerEvent<SVGSVGElement>) => { const box = event.currentTarget.getBoundingClientRect(); return [event.clientX - box.left, event.clientY - box.top] }
  const isInside = (px: number, py: number) => px >= left - 2 && px <= right + 8 && py >= top - 16 && py <= bottom

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const [px, py] = readAt(event)
    if (down.current && (down.current.moved || Math.abs(px - down.current.x) > 4) && event.pointerType !== 'touch') {
      down.current.moved = true
      const [a, b] = [near(Math.min(px, down.current.x)), near(Math.max(px, down.current.x))]
      setNow(null)
      if (a !== b) setPart([places[a], places[b]])
      return
    }
    if (!isInside(px, py) || isSliding) { if (now) setNow(null); return }
    const at = near(px)
    const line = focus ?? nearest(at, py)
    if (now?.at !== at || now.line !== line) setNow({ at, line })
  }
  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    const [px, py] = readAt(event)
    if (event.button || !isInside(px, py)) return
    down.current = { x: px, moved: false }
    if (event.pointerType !== 'touch') event.currentTarget.setPointerCapture?.(event.pointerId)
  }
  const onPointerUp = (event: PointerEvent<SVGSVGElement>) => {
    const was = down.current
    down.current = null
    if (!was || was.moved) return
    if (part) { setPart(null); return }
    const [px, py] = readAt(event)
    const line = nearest(near(px), py)
    const point = line === null ? null : drawn[line].points[near(px)]
    if (point && props.onPick) props.onPick(lines[line!], point)
  }
  const onWheel = (event: WheelEvent<SVGSVGElement>) => {
    if (!(event.ctrlKey || event.metaKey) || props.x.places) return
    const at = x.back(event.clientX - event.currentTarget.getBoundingClientRect().left)
    const by = Math.exp(event.deltaY * 0.006)
    const into = isLog ? Math.log10 : (value: number) => value
    const out = isLog ? (value: number) => 10 ** value : (value: number) => value
    const [low, high] = [Math.max(whole[0], out(into(at) - (into(at) - into(ends[0])) * by)), Math.min(whole[1], out(into(at) + (into(ends[1]) - into(at)) * by))]
    if (places.filter(one => one >= low && one <= high).length < 8) return
    onView(low <= whole[0] && high >= whole[1] ? null : [low, high])
  }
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
    if (event.target !== event.currentTarget) return
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    const turn = { ArrowUp: -1, ArrowDown: 1 }[event.key]
    if (step === undefined && turn === undefined) return
    event.preventDefault()
    const at = clamp((now?.at ?? to) + (step ?? 0) * (event.shiftKey ? 10 : 1), from, to)
    const order = shown.filter(one => drawn[one].amounts[at]).sort((a, b) => drawn[b].amounts[at]!.value - drawn[a].amounts[at]!.value)
    const line = order.length ? order[clamp(order.indexOf(now?.line ?? order[0]) + (turn ?? 0), 0, order.length - 1)] : null
    setNow({ at, line })
  }
  return {
    focus,
    setFocus,
    /** What is read now; nothing while the lines slide, or when it has left the picture. */
    now: now && now.at >= from && now.at <= to && !isSliding ? now : null,
    clearNow: () => setNow(null),
    part,
    clearPart: () => setPart(null),
    stretch: part && [near(x(part[0])), near(x(part[1]))],
    on: { onPointerMove, onPointerDown, onPointerUp, onWheel, onKeyDown, onPointerLeave: () => setNow(null), onDoubleClick: () => { if (view) onView(null) } },
  }
}
