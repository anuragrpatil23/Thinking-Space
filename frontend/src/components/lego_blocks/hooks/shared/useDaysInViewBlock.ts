// Which of the days under one another is at the top of what one sees, and going to
// one of them. Each day's element says which it is with `data-day-part` (DayPartBlock
// does). One observer looks at the days as they cross the line under the head of the
// scroller; nothing runs for each frame of scrolling. The day is not React state: only
// what shows it is drawn again (`useDayInViewBlock`), never the list.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { scrollParentBlock } from '@/components/lego_blocks/units/scrollParentBlock'

/** This far under the head a day counts as the one at the top. */
const LINE_PX = 24

export interface DaysInViewBlock {
  /** For the element the days are in. The scroller is the nearest one around it, or itself; its `scroll-padding-top` is the height of a head that stays. */
  ref: (element: HTMLElement | null) => void
  /**
   * To the head of a day, also of one that is only being drawn now. `open` unfolds it, and is drawn before going there:
   * a folded day near the end cannot reach the top, and is lost once the list grows.
   */
  goTo: (day: string, open?: () => void) => void
  subscribe: (listener: () => void) => () => void
  /** Null before anything was measured. */
  current: () => string | null
}

const scrollerOf = (element: HTMLElement): HTMLElement =>
  (/auto|scroll/.test(getComputedStyle(element).overflowY) ? element : scrollParentBlock(element) ?? document.documentElement)

const partsIn = (element: HTMLElement): HTMLElement[] => [...element.querySelectorAll<HTMLElement>('[data-day-part]')]

/** `drawn`: the days whose elements are there, in their order. `isWhole`: no older one is still to be drawn. */
export function useDaysInViewBlock(drawn: readonly string[], isWhole = true): DaysInViewBlock {
  const whole = useRef(isWhole)
  whole.current = isWhole
  const holder = useRef<HTMLElement | null>(null)
  const shown = useRef<string | null>(null)
  /** Gone to and not there yet; and the last one gone to, which near the end of the list cannot reach the top. */
  const pending = useRef<string | null>(null)
  const goneTo = useRef<string | null>(null)
  const listeners = useRef(new Set<() => void>())
  const watch = useRef<() => void>(() => undefined)

  const show = useCallback((day: string | null) => {
    if (shown.current === day) return
    shown.current = day
    for (const listener of [...listeners.current]) listener()
  }, [])

  const arrive = useCallback(() => {
    const asked = pending.current
    if (!asked || !holder.current) return
    // Drawn from the newest on: once an older one is there and this one is not, there is nothing on it.
    // With everything drawn and none as old, the oldest there is.
    const parts = partsIn(holder.current)
    const part = parts.find(element => element.dataset.dayPart! <= asked) ?? (whole.current ? parts[parts.length - 1] : undefined)
    if (!part) {
      if (whole.current) pending.current = null
      return
    }
    const day = part.dataset.dayPart!
    pending.current = null
    goneTo.current = day
    part.scrollIntoView({ block: 'start' })
    show(day)
  }, [show])
  // After every drawing: a day that was folded or not loaded is there only then.
  useLayoutEffect(arrive)

  const days = drawn.join(' ')
  const observe = useCallback(() => {
    watch.current()
    const element = holder.current
    if (!element) return
    const scroller = scrollerOf(element)
    let crossings: IntersectionObserver | null = null
    const look = () => {
      crossings?.disconnect()
      const line = (parseFloat(getComputedStyle(scroller).scrollPaddingTop) || 0) + LINE_PX
      crossings = new IntersectionObserver(() => {
        const parts = partsIn(element)
        const top = scroller.getBoundingClientRect().top + line + 1
        const over = parts.filter(part => part.getBoundingClientRect().top <= top).pop() ?? parts[0]
        const isAtEnd = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2
        if (!isAtEnd) goneTo.current = null
        if (!pending.current) show(goneTo.current ?? over?.dataset.dayPart ?? null)
      }, { root: scroller, rootMargin: `0px 0px ${line - scroller.clientHeight}px 0px` })
      for (const part of partsIn(element)) crossings.observe(part)
    }
    // The line is counted from the bottom, so another height is another line.
    const sizes = new ResizeObserver(look)
    sizes.observe(scroller)
    look()
    watch.current = () => { sizes.disconnect(); crossings?.disconnect(); watch.current = () => undefined }
  }, [show])
  useEffect(() => { observe(); return () => watch.current() }, [observe, days])

  return useMemo(() => ({
    ref: (element) => {
      holder.current = element
      if (element) observe()
      else watch.current()
    },
    goTo: (day, open) => { if (open) flushSync(open); pending.current = day; arrive() },
    subscribe: (listener) => { listeners.current.add(listener); return () => { listeners.current.delete(listener) } },
    current: () => shown.current,
  }), [arrive, observe])
}

/** For an element that has a ref of its own already, and a list whose days are told only sometimes. */
export function useHeldDaysBlock(inView: DaysInViewBlock | null | undefined, holder: RefObject<HTMLElement | null>): void {
  const hold = inView?.ref
  useEffect(() => {
    hold?.(holder.current)
    return () => hold?.(null)
  }, [hold, holder])
}

export const useDayInViewBlock = (inView: DaysInViewBlock): string | null => useSyncExternalStore(inView.subscribe, inView.current)

/** The day to go to for one that was asked for, of those there are (the newest first): that one, else the nearest older. A step on that would lead back goes to the next newer. */
export function nearestDayBlock(days: readonly string[], asked: string, from: string | null): string | null {
  const older = days.find(day => day <= asked) ?? days[days.length - 1] ?? null
  if (from === null || asked <= from || older === null || older > from) return older
  return days.filter(day => day > from).pop() ?? older
}
