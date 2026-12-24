import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { RssArticleNavStateBlock, RssFeedItemBlock, RssFeedResultBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import type { RssVisibleRowBlock } from '@/services/lego_blocks/units/rssRowsBlock'

/**
 * The row the reader is on in the feed panel: which one is marked, which is open, the arrow keys, and the
 * next and previous the open article offers. `rows` is every row on screen, in order.
 */
export function useRssPanelRowsBlock({ rows: visibleRows, feeds, removing, onPick, onOpen, articleOpen, onNavStateChange }: {
  rows: RssVisibleRowBlock[]
  feeds: RssFeedResultBlock[]
  /** Read articles are being picked to go: a click picks (`onPick`) and opens nothing. */
  removing: boolean
  onPick: (itemId: string) => void
  /** Show an article; `onGone` when it was removed from there. */
  onOpen: (item: RssFeedItemBlock, onGone: () => void) => void
  articleOpen: boolean | undefined
  onNavStateChange: ((nav: RssArticleNavStateBlock | null) => void) | undefined
}) {
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null)
  // Row of the article currently open in the reader — anchors its next/prev.
  const [activeRowId, setActiveRowId] = useState<string | null>(null)
  // Row buttons keyed by rowId, so arrow keys can move DOM focus between them.
  const itemButtonRefs = useRef(new Map<string, HTMLButtonElement>())
  const registerItemButton = useCallback((rowId: string, node: HTMLButtonElement | null) => {
    if (node) itemButtonRefs.current.set(rowId, node)
    else itemButtonRefs.current.delete(rowId)
  }, [])

  const itemsById = useMemo(() => {
    const map = new Map<string, RssFeedItemBlock>()
    for (const feed of feeds) for (const item of feed.items) map.set(item.id, item)
    return map
  }, [feeds])

  // Through a ref, so that a pick does not give every row a new click handler
  const onPickRef = useRef(onPick)
  onPickRef.current = onPick
  const handleItemClick = useCallback((item: RssFeedItemBlock, rowId: string) => {
    if (removing) {
      onPickRef.current(item.id)
      return
    }
    setSelectedItemId(item.id)
    setActiveRowId(rowId)
    if (!item.link) return
    // Opening deliberately does NOT mark read — arrow keys open articles as you
    // move, so "opened" no longer means "read". The reader reports actual
    // engagement (scrolling or dwelling) back through its onItemUpdate.
    onOpen(item, () => {
      setSelectedItemId(null)
      setActiveRowId(null)
    })
  }, [removing, onOpen])

  /** Move the focus and the selection to a row, and open its article. The row is kept mid-list, so the next
   *  rows are always in view (focus alone scrolls it to the bottom edge). */
  const goToRow = useCallback((target: RssVisibleRowBlock) => {
    const button = itemButtonRefs.current.get(target.rowId)
    button?.focus({ preventScroll: true })
    button?.scrollIntoView({ block: 'center' })
    setSelectedItemId(target.itemId)
    const item = itemsById.get(target.itemId)
    if (item) handleItemClick(item, target.rowId)
  }, [itemsById, handleItemClick])

  /** Open the row `delta` rows from `fromRowId`; false when there is none. */
  const stepToRow = useCallback((fromRowId: string, delta: number) => {
    const currentIndex = visibleRows.findIndex(row => row.rowId === fromRowId)
    if (currentIndex === -1) return false
    const target = visibleRows[currentIndex + delta]
    if (!target) return false
    goToRow(target)
    return true
  }, [visibleRows, goToRow])

  // From a "From other sources" row (it sits after its group's stories): ↓ opens
  // the first story after the group, ↑ its last one, so reading carries on
  const handleDigestKeyDown = useCallback((groupKey: string, event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const rows = visibleRows
    let last = -1
    rows.forEach((row, i) => { if (row.group === groupKey) last = i })
    const firstAfter = last >= 0 ? last + 1 : rows.findIndex(row => (row.group ?? '') > groupKey)
    const target = rows[event.key === 'ArrowDown' ? firstAfter : (last >= 0 ? last : firstAfter - 1)]
    if (!target) return
    event.preventDefault()
    goToRow(target)
  }, [visibleRows, goToRow])

  /** Two keyboard modes, both driven from the focused row button (focus stays on
   *  it even while the reader is open, so the keys keep landing here):
   *
   *  - Nothing open: ↑/↓ move to the next row AND open it, so a reading session
   *    starts on the first keypress. That immediately puts us in the other mode.
   *  - Article open: ←/→ step through articles; ↑/↓ are let through to the
   *    reader's window listener, which scrolls the article body instead.
   *
   *  Enter/Space still open via the button's native click handling, but they are
   *  no longer required for anything. */
  const handleItemKeyDown = useCallback((rowId: string, event: KeyboardEvent<HTMLButtonElement>) => {
    if (removing) return
    if (articleOpen) {
      // ←/→ are handled by the reader (it owns nav); ↑/↓ scroll the article.
      // Either way the panel must not also move the row selection.
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    // Only swallow the scroll once we know there is a row to move to, so the
    // first/last row still scrolls the list normally.
    if (stepToRow(rowId, event.key === 'ArrowDown' ? 1 : -1)) event.preventDefault()
  }, [removing, articleOpen, stepToRow])

  // Publish next/prev for the open article upward, so the reader can drive the
  // same queue without the user bouncing back to the list.
  const activeIndex = activeRowId ? visibleRows.findIndex(row => row.rowId === activeRowId) : -1
  useEffect(() => {
    if (!onNavStateChange) return
    if (activeIndex === -1) {
      onNavStateChange(null)
      return
    }
    const currentRowId = visibleRows[activeIndex].rowId
    onNavStateChange({
      position: activeIndex + 1,
      total: visibleRows.length,
      hasPrev: activeIndex > 0,
      hasNext: activeIndex < visibleRows.length - 1,
      goPrev: () => { stepToRow(currentRowId, -1) },
      goNext: () => { stepToRow(currentRowId, 1) },
    })
  }, [onNavStateChange, activeIndex, visibleRows, stepToRow])

  /** Mark a row and bring it into view, without opening it. */
  const showRow = useCallback(({ rowId, itemId }: RssVisibleRowBlock) => {
    setSelectedItemId(itemId)
    setActiveRowId(rowId)
    // After the unfolded rows are drawn
    requestAnimationFrame(() => requestAnimationFrame(() => itemButtonRefs.current.get(rowId)?.scrollIntoView({ block: 'center' })))
  }, [])

  return { selectedItemId, registerItemButton, handleItemClick, handleItemKeyDown, handleDigestKeyDown, showRow }
}
