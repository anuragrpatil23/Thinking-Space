import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { tableSelectionBoxBlock, type TableSelectionBoxBlock, type TableSelectionStoreBlock } from '@/services/lego_blocks/units/tableSelectionBlock'
import { scrollsDownBlock } from '@/services/lego_blocks/units/tablePlaceBlock'
import type { TableSumBlock } from '@/services/lego_blocks/units/tableValuesBlock'
import { formatTabNumberBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { cn } from '@/lib/utils'

/** Where a selected block lies in the table, in pixels from its top left. */
export interface TableBlockPlaceBlock {
  top: number
  height: number
  /** The part that scrolls sideways. */
  left: number
  width: number
  /** How far the table can slide before the moving part goes behind the pinned columns; `null` with none pinned. */
  behind: number | null
  /** The part over the pinned columns, which stay. */
  pinned: { left: number; width: number } | null
}

const EDGE = 'pointer-events-none absolute left-0 top-0 hidden border-2 border-[var(--accent-line)] bg-[color-mix(in_srgb,var(--accent-line)_12%,transparent)]'

/**
 * The selected cells as one rectangle over the table: two where pinned columns
 * are part of it, since those do not move sideways. It follows the store by
 * itself, so a drag draws nothing but this.
 */
export function DataTableSelectionBlock({ store, placeOf }: {
  store: TableSelectionStoreBlock
  placeOf: (box: TableSelectionBoxBlock) => TableBlockPlaceBlock | null
}) {
  const moving = useRef<HTMLDivElement>(null)
  const pinned = useRef<HTMLDivElement>(null)
  const latest = useRef(placeOf)
  latest.current = placeOf
  // What has slid behind the pinned columns is cut off there: under their cells it would show through at the lines between rows.
  const clip = useRef((behind: number | null) => {
    const mark = moving.current
    if (mark) mark.style.clipPath = behind === null ? '' : `inset(0 0 0 ${Math.max(0, (mark.parentElement?.scrollLeft ?? 0) - behind)}px)`
  })
  const place = useRef(() => {
    const at = store.get()
    const now = at && latest.current(tableSelectionBoxBlock(at))
    const put = (mark: HTMLDivElement | null, left: number, width: number) => {
      if (!mark) return
      mark.style.display = now && width > 0 ? 'block' : 'none'
      if (!now || width <= 0) return
      Object.assign(mark.style, { transform: `translate(${left}px, ${now.top}px)`, width: `${width}px`, height: `${now.height}px` })
    }
    put(moving.current, now?.left ?? 0, now?.width ?? 0)
    clip.current(now?.behind ?? null)
    put(pinned.current, now?.pinned?.left ?? 0, now?.pinned?.width ?? 0)
    if (moving.current && pinned.current && now) {
      // One block: no line where the two halves meet.
      moving.current.style.borderLeftWidth = now.pinned && now.width > 0 ? '0' : ''
      pinned.current.style.borderRightWidth = now.width > 0 ? '0' : ''
    }
  })
  // After each drawing of the table: other rows may be on screen, or other columns.
  useLayoutEffect(() => place.current())
  useEffect(() => store.subscribe(place.current), [store])
  useEffect(() => {
    const box = moving.current?.parentElement
    const onScroll = () => {
      const at = store.get()
      const now = at && latest.current(tableSelectionBoxBlock(at))
      if (now && now.behind !== null) clip.current(now.behind)
    }
    box?.addEventListener('scroll', onScroll, { passive: true })
    return () => box?.removeEventListener('scroll', onScroll)
  }, [store])
  return (
    <>
      <div className="sticky left-0 z-[2] h-0 w-0"><div ref={pinned} data-table-block="" className={EDGE} /></div>
      <div ref={moving} data-table-block="" className={cn(EDGE, 'z-0')} />
    </>
  )
}

/** Past this many lines, the bar waits for the drag to rest before it adds up. */
const ADD_UP_AT_ONCE = 5_000

/** A table this low would lie under its own bar: the bar goes below it. */
const LOW_TABLE = 200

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

/** What is selected, at the foot of its table: how many cells, their total and average, and copying them. */
export function DataTableSumBlock({ store, frame, sumOf, said, onCopy, onChart }: {
  store: TableSelectionStoreBlock
  /** What the table is drawn in. */
  frame: RefObject<HTMLElement | null>
  sumOf: (box: TableSelectionBoxBlock) => { cells: number; columns: number; sum: TableSumBlock | null; say?: (value: number) => string }
  said: string
  onCopy: (withHeadings: boolean) => void
  onChart?: () => void
}) {
  const [now, setNow] = useState<{ cells: number; columns: number; sum: TableSumBlock | null; say?: (value: number) => string } | null>(null)
  const latest = useRef(sumOf)
  latest.current = sumOf
  useEffect(() => {
    let timer = 0
    let frame = 0
    const add = () => {
      frame = 0
      const at = store.get()
      setNow(at ? latest.current(tableSelectionBoxBlock(at)) : null)
    }
    const unsubscribe = store.subscribe(() => {
      const at = store.get()
      window.clearTimeout(timer)
      if (at && Math.abs(at.toLine - at.line) > ADD_UP_AT_ONCE) timer = window.setTimeout(add, 90)
      else if (!frame) frame = requestAnimationFrame(add)
    })
    return () => { unsubscribe(); window.clearTimeout(timer); cancelAnimationFrame(frame) }
  }, [store])
  const isShown = said !== '' || (now !== null && now.cells > 1)
  const bar = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!isShown) return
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
  }, [isShown, frame, now])
  return createPortal(
    <>
      <span role="status" className="sr-only">{said}</span>
      {isShown && (
        <div ref={bar} data-table-bar="" className="ltm-popover fixed z-40 flex -translate-x-1/2 items-center gap-4 whitespace-nowrap rounded-full py-1.5 pl-4 pr-1.5 text-body tabular-nums">
          {said ? <span className="font-medium">{said}</span> : <span><b className="font-semibold">{now!.cells.toLocaleString()}</b> <span className="text-muted-foreground">cells{now!.columns > 1 && ` in ${now!.columns} columns`}</span></span>}
          {now?.sum && now.sum.count > 1 && (
            <>
              <span><span className="text-muted-foreground">Total</span> <b className="font-semibold">{(now.say ?? formatTabNumberBlock)(now.sum.total)}</b></span>
              <span><span className="text-muted-foreground">Average</span> <b className="font-semibold">{(now.say ?? formatTabNumberBlock)(now.sum.average)}</b></span>
            </>
          )}
          {now ? (
            <span className="flex gap-1.5">
              <Button variant="outline" size="sm" className="rounded-full" onClick={() => onCopy(false)}>Copy</Button>
              {onChart && <Button variant="outline" size="sm" className="rounded-full" onClick={onChart}>Chart</Button>}
            </span>
          ) : <span className="py-1 pr-2.5" />}
        </div>
      )}
    </>,
    document.body,
  )
}
