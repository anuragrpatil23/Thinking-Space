import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { tableSelectionBoxBlock, type TableSelectionBoxBlock, type TableSelectionStoreBlock } from '@/services/lego_blocks/units/tableSelectionBlock'
import { scrollsDownBlock } from '@/services/lego_blocks/units/tablePlaceBlock'
import type { TableSumBlock } from '@/services/lego_blocks/units/tableValuesBlock'
import { formatTabNumberBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { cn } from '@/lib/utils'

/** Past this many lines, adding up waits for the drag to rest. */
const ADD_UP_AT_ONCE = 5_000
/** A drag that has stopped this long is over, for a screen reader. */
const RESTED_MS = 600
/** A table this low would lie under its own bar: the bar goes below it. */
const LOW_TABLE = 320

interface TableSumNow { cells: number; sum: TableSumBlock | null; say?: (value: number) => string }

/** Puts the bar at the foot of its table, or of the part of it in view; out of view, away. */
function placeBar(bar: HTMLElement, frame: HTMLElement) {
  const table = frame.getBoundingClientRect()
  const room = scrollsDownBlock(frame)?.getBoundingClientRect()
  const top = Math.max(0, room?.top ?? 0)
  const bottom = Math.min(window.innerHeight, room?.bottom ?? Infinity)
  const foot = table.height < LOW_TABLE ? table.bottom + bar.offsetHeight + 8 : table.bottom - 12
  bar.style.visibility = table.bottom < top + bar.offsetHeight || table.top > bottom - bar.offsetHeight ? 'hidden' : ''
  bar.style.top = `${Math.round(Math.min(foot, bottom - 12) - bar.offsetHeight)}px`
  bar.style.left = `${Math.round((Math.max(0, table.left) + Math.min(window.innerWidth, table.right)) / 2)}px`
}

/** The same numbers in a small bar over the rows, where no tab is in sight to hold them. */
function FloatingBar({ frame, children }: { frame: RefObject<HTMLElement | null>; children: ReactNode }) {
  const bar = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    let moved = 0
    const put = () => { moved = 0; if (bar.current && frame.current) placeBar(bar.current, frame.current) }
    const later = () => { if (!moved) moved = requestAnimationFrame(put) }
    put()
    window.addEventListener('scroll', later, { capture: true, passive: true })
    window.addEventListener('resize', later, { passive: true })
    return () => {
      cancelAnimationFrame(moved)
      window.removeEventListener('scroll', later, { capture: true })
      window.removeEventListener('resize', later)
    }
  })
  return createPortal(
    <div ref={bar} data-table-bar="" className="ltm-popover pointer-events-none fixed z-40 -translate-x-1/2 whitespace-nowrap rounded-full px-4 py-2 text-body tabular-nums text-muted-foreground">{children}</div>,
    document.body,
  )
}

/**
 * What the table's tab says first: how many rows, or, while cells are selected,
 * how many those are and what they come to; for a moment, what a copy or a
 * change did. It follows the selection by itself, so a drag draws nothing else.
 */
export function DataTableSumBlock({ store, frame, sumOf, said, children }: {
  store: TableSelectionStoreBlock
  /** What the table is drawn in. */
  frame: RefObject<HTMLElement | null>
  sumOf: (box: TableSelectionBoxBlock) => TableSumNow
  said: string
  /** The row count, in a tab. Left out for a table without one. */
  children?: ReactNode
}) {
  const [now, setNow] = useState<TableSumNow | null>(null)
  const latest = useRef(sumOf)
  latest.current = sumOf
  useEffect(() => {
    let timer = 0
    let drawn = 0
    const add = () => {
      drawn = 0
      const at = store.get()
      const next = at && latest.current(tableSelectionBoxBlock(at))
      setNow(next && next.cells > 1 ? next : null)
    }
    const unsubscribe = store.subscribe(() => {
      const at = store.get()
      window.clearTimeout(timer)
      if (at && Math.abs(at.toLine - at.line) > ADD_UP_AT_ONCE) timer = window.setTimeout(add, 90)
      else if (!drawn) drawn = requestAnimationFrame(add)
    })
    return () => { unsubscribe(); window.clearTimeout(timer); cancelAnimationFrame(drawn) }
  }, [store])

  const sum = now?.sum && now.sum.count > 1 ? now.sum : null
  const say = now?.say ?? formatTabNumberBlock
  const words = now && `${now.cells.toLocaleString()} cells${sum ? `, total ${say(sum.total)}, average ${say(sum.average)}` : ''}`
  const [rested, setRested] = useState('')
  useEffect(() => {
    if (!words) { setRested(''); return }
    const timer = window.setTimeout(() => setRested(words), RESTED_MS)
    return () => window.clearTimeout(timer)
  }, [words])

  const inTab = children !== undefined
  const isShown = said !== '' || now !== null
  const own = useRef<HTMLSpanElement>(null)
  const [isInSight, setIsInSight] = useState(true)
  useEffect(() => {
    if (!inTab || !isShown || !own.current || typeof IntersectionObserver === 'undefined') return
    const watch = new IntersectionObserver(([entry]) => setIsInSight(entry.isIntersecting))
    watch.observe(own.current)
    return () => { watch.disconnect(); setIsInSight(true) }
  }, [inTab, isShown])

  const seen = said ? <span className="block max-w-[52ch] truncate font-medium text-foreground" title={said}>{said}</span> : now && (
    <>
      <span className={cn(sum && 'ltm-table-cells')}><b className="font-semibold text-foreground">{now.cells.toLocaleString()}</b> cells{sum && ' · '}</span>
      {sum && <><span className="ltm-table-total-word">Total </span><b className="font-semibold text-foreground">{say(sum.total)}</b></>}
      {sum && <span className="ltm-table-average"> · Average <b className="font-semibold text-foreground">{say(sum.average)}</b></span>}
    </>
  )
  return (
    <>
      <span role="status" data-not-text="" className="sr-only">{said || rested}</span>
      {inTab && <span ref={own} aria-hidden={isShown || undefined} data-table-sum={isShown ? '' : undefined} className={cn('whitespace-nowrap tabular-nums', !isShown && 'ltm-table-rows')}>{isShown ? seen : children}</span>}
      {isShown && (!inTab || !isInSight) && <FloatingBar frame={frame}>{seen}</FloatingBar>}
    </>
  )
}
