import { useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { scrollParentBlock } from '@/components/lego_blocks/units/scrollParentBlock'
import type { DataTableExtraBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'

/** What moves when one opens over the table: the tabs of its bar, and its card. */
const partsOf = (card: HTMLElement): HTMLElement[] => {
  const top = card.previousElementSibling
  return [...(top?.querySelectorAll<HTMLElement>('.ltm-table-left, .ltm-table-middle, .ltm-table-tab') ?? []), card]
}
const pressOf = (card: HTMLElement, key: string) => [...(card.previousElementSibling?.querySelectorAll<HTMLElement>('[data-extra-press]') ?? [])].find(one => one.dataset.extraPress === key)

/**
 * Keeps the pressed word under the pointer. In a narrow table its line changes places with the table's controls, and
 * the browser, which holds on to whatever it takes for the page's text, would scroll the word away.
 */
function holdInPlace(press: HTMLElement, top: number) {
  const scroller = scrollParentBlock(press)
  if (!scroller) return
  const { overflowAnchor } = scroller.style
  scroller.style.overflowAnchor = 'none'
  scroller.scrollTop += press.getBoundingClientRect().top - top
  requestAnimationFrame(() => requestAnimationFrame(() => { scroller.style.overflowAnchor = overflowAnchor }))
}

/**
 * What belongs to the shared table and opens over it, on a card of its own: one at a time. The table and its controls
 * give way to it, gliding from where they were; the word that was pressed stays, and keeps the keyboard.
 */
export function useTableExtrasBlock<T>({ extras = [], enabled, card }: { extras?: Array<DataTableExtraBlock<T>>; enabled: boolean; card: RefObject<HTMLElement> }) {
  const [openKey, setOpenKey] = useState<string | null>(null)
  /** How often each was cleared: it is made anew then, with nothing typed in it. */
  const [rounds, setRounds] = useState<Record<string, number>>({})
  /** Where everything stood as one was opened or closed, the word pressed for it, and whether it had the keyboard. */
  const before = useRef<{ tops: Map<HTMLElement, number>; pressTop: number; press: HTMLElement | undefined; focus: boolean } | null>(null)
  useLayoutEffect(() => {
    const was = before.current
    before.current = null
    if (!was || !card.current) return
    // Its tab may have been put elsewhere in the page's order, which takes the keyboard from it.
    if (was.focus) was.press?.focus({ preventScroll: true })
    if (was.press) holdInPlace(was.press, was.pressTop)
    if (typeof card.current.animate !== 'function' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    for (const part of partsOf(card.current)) {
      const by = (was.tops.get(part) ?? 0) - part.getBoundingClientRect().top
      if (was.tops.has(part) && Math.abs(by) >= 1) part.animate([{ translate: `0 ${by}px` }, { translate: '0 0' }], { duration: 200, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' })
    }
  }, [openKey, card])
  const all = enabled ? extras : []
  const open = all.find(extra => extra.key === openKey) ?? null
  const show = (key: string | null, pressed: string) => {
    const element = card.current
    const press = element ? pressOf(element, pressed) : undefined
    before.current = element && { tops: new Map(partsOf(element).map(part => [part, part.getBoundingClientRect().top])), press, pressTop: press?.getBoundingClientRect().top ?? 0, focus: Boolean(press?.closest('[data-table-tools]')?.contains(document.activeElement)) }
    setOpenKey(key)
  }
  return {
    all,
    open,
    toggle: (key: string) => show(key === openKey ? null : key, key),
    /** Esc goes back a step: from a field to the word it was opened with, and from there it closes. */
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || !open || !(event.target instanceof HTMLElement)) return
      event.preventDefault()
      event.stopPropagation()
      if (event.target.closest('input, textarea, [contenteditable="true"]')) { if (card.current) pressOf(card.current, open.key)?.focus({ preventScroll: true }) }
      else show(null, open.key)
    },
    /** Those there are now: the open one, and one closed with something asked, which has to stay as it was left. */
    made: all.filter(extra => extra === open || extra.asked).map(extra => ({ extra, round: `${extra.key}-${rounds[extra.key] ?? 0}` })),
    clear: (extra: DataTableExtraBlock<T>) => {
      extra.asked?.onClear()
      setRounds(now => ({ ...now, [extra.key]: (now[extra.key] ?? 0) + 1 }))
    },
  }
}
