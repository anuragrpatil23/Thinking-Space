import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react'

/**
 * What gives way in the bar over the shared table, a step at a time, until it fits (themes/table.css says
 * how each looks): the words that have an icon, the views' own counts, one line for two, the words beside
 * the counts. What stands in the middle gives up its figure before the tools their words, then has a line of its own
 * across the card (`own`), on a phone always. While something is searched for it stays on as many lines as it had, so that the rows do not
 * move; the action, the menus and the looks step aside for the field.
 */
const ONE_LINE = ['', 'tight', 'tight few']
const TWO_LINES = ['lines', 'lines few', 'lines tight few']
const FINDING = ['', 'tight', 'tight few', 'tight few aside', 'tight few aside short']

/** With something in the middle: it stays between the two while they and its name fit. */
const MIDDLE = ['', 'bare', 'bare tight', 'bare tight few']
const own = (steps: string[]) => steps.map(step => `own ${step}`.trim())

/** Measured from the page as it is, and written on it as a mark: nothing is drawn again. */
export function useTableBarRoomBlock(bar: RefObject<HTMLElement | null>, isFinding: boolean, isPhone = false): void {
  const finding = useRef(isFinding)
  finding.current = isFinding
  const fit = useCallback(() => {
    const element = bar.current
    const width = element?.clientWidth ?? 0
    // Not laid out: nothing is known, nothing changes.
    if (!element || width === 0) return
    const all = ([...element.children] as HTMLElement[]).filter(part => !part.classList.contains('ltm-table-extra-card'))
    const parts = all.filter(part => !part.classList.contains('ltm-table-middle'))
      // Left to right, whatever comes first for the keyboard.
      .sort((one, other) => Number(other.classList.contains('ltm-table-left')) - Number(one.classList.contains('ltm-table-left')))
    const hasMiddle = parts.length < all.length
    const isTwo = (element.dataset.room ?? '').includes('lines')
    const isOwn = hasMiddle && (isPhone || (finding.current && (element.dataset.room ?? '').split(' ').includes('own')))
    const plain = finding.current ? FINDING.map(step => (isTwo ? `lines ${step}` : step))
      : parts.length > 1 ? [...ONE_LINE, ...TWO_LINES] : ['', 'tight', 'tight short']
    const steps = !hasMiddle ? plain : isOwn ? own(plain) : finding.current ? plain.map(step => `bare ${step}`) : [...MIDDLE, ...own(plain)]
    element.dataset.measuring = ''
    for (const step of steps) {
      element.dataset.room = step
      const widths = (step.startsWith('own') ? parts : all).map(part => part.offsetWidth)
      const needed = step.includes('lines') ? Math.max(...widths) : widths.reduce((sum, one) => sum + one, 16 * (widths.length - 1))
      if (needed <= width) break
    }
    // The views may slide on a line of their own; the counts give up their words only for want of room themselves.
    if (parts.length > 1 && !finding.current && parts[parts.length - 1].offsetWidth > width) element.dataset.room += ' short'
    delete element.dataset.measuring
  }, [bar, isPhone])
  useLayoutEffect(fit)
  useLayoutEffect(() => {
    const element = bar.current
    if (!element || typeof ResizeObserver === 'undefined') return
    let was = element.clientWidth
    const observer = new ResizeObserver(() => {
      // Its height follows from what is done here.
      if (element.clientWidth === was) return
      was = element.clientWidth
      fit()
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [bar, fit])
}
