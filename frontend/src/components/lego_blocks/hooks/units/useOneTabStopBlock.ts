import { useCallback, useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from 'react'
import { showKeyboardFocusBlock } from '@/services/lego_blocks/units/keyboardNavBlock'

/**
 * Leaves one of a list's rows to the Tab key: the one with the focus, else the
 * one marked as current, else `last`, else the picked or the first.
 */
export function keepOneTabStopBlock(list: HTMLElement | null, items: string, last: HTMLElement | null = null): HTMLElement | null {
  const rows = [...(list?.querySelectorAll<HTMLElement>(items) ?? [])]
  const stop = rows.find(row => row === document.activeElement)
    ?? rows.find(row => row.hasAttribute('aria-current'))
    ?? rows.find(row => row === last)
    ?? rows.find(row => row.getAttribute('aria-pressed') === 'true')
    ?? rows[0] ?? null
  for (const row of rows) {
    const index = row === stop ? 0 : -1
    if (row.tabIndex !== index) row.tabIndex = index
  }
  return stop
}

/**
 * A long list as one stop of the Tab key, as on a Mac: Tab goes in once and
 * out again, ↑ and ↓ move between its rows, Home and End to the ends, ← to the
 * heading above (a row that folds, with `aria-expanded`). Put what it returns
 * on the list's element. A row that does something of its own with a key says
 * so with `preventDefault`, and is left alone.
 *
 * Not for a list beside what it opens (ListAndReadingBlock), nor for a table
 * (DataTableBlock): both have this in them.
 */
export function useOneTabStopBlock(list: RefObject<HTMLElement | null>, { items = 'button, a[href]', paused = false }: {
  /** Which elements in it are its rows. */
  items?: string
  /** The arrow keys mean something else now (they scroll what is open beside it). */
  paused?: boolean
} = {}) {
  const last = useRef<HTMLElement | null>(null)
  const keep = useCallback(() => { last.current = keepOneTabStopBlock(list.current, items, last.current) }, [list, items])
  // After every drawing: rows come, go and fold.
  useLayoutEffect(keep)
  const onKeyDown = useCallback((event: KeyboardEvent<HTMLElement>) => {
    if (paused || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
    const rows = [...(list.current?.querySelectorAll<HTMLElement>(items) ?? [])]
    const at = rows.findIndex(row => row === event.target)
    if (at < 0) return
    const next = event.key === 'ArrowDown' ? rows[at + 1]
      : event.key === 'ArrowUp' ? rows[at - 1]
        : event.key === 'Home' ? rows[0]
          : event.key === 'End' ? rows[rows.length - 1]
            : event.key === 'ArrowLeft' ? rows.slice(0, at).reverse().find(row => row.hasAttribute('aria-expanded'))
              : undefined
    if (!next) return
    event.preventDefault()
    showKeyboardFocusBlock()
    next.focus()
  }, [list, items, paused])
  return { onFocus: keep, onKeyDown }
}
