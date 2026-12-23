import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { tableSelectionBoxBlock, type TableSelectionBoxBlock, type TableSelectionStoreBlock } from '@/services/lego_blocks/units/tableSelectionBlock'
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
  return (
    <>
      <div className="sticky left-0 z-[2] h-0 w-0"><div ref={pinned} data-table-block="" className={EDGE} /></div>
      <div ref={moving} data-table-block="" className={cn(EDGE, 'z-0')} />
    </>
  )
}

/** Past this many lines, the bar waits for the drag to rest before it adds up. */
const ADD_UP_AT_ONCE = 5_000

/** What is selected, at the bottom of the window: how many cells, their total and average, and copying them. */
export function DataTableSumBlock({ store, sumOf, said, onCopy }: {
  store: TableSelectionStoreBlock
  sumOf: (box: TableSelectionBoxBlock) => { cells: number; sum: TableSumBlock | null }
  said: string
  onCopy: (withHeadings: boolean) => void
}) {
  const [now, setNow] = useState<{ cells: number; sum: TableSumBlock | null } | null>(null)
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
  const isShown = now !== null && (now.cells > 1 || said !== '')
  return createPortal(
    <>
      <span role="status" className="sr-only">{said}</span>
      {isShown && (
        <div data-table-bar="" className="ltm-popover fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-4 whitespace-nowrap rounded-full py-1.5 pl-4 pr-1.5 text-body tabular-nums">
          {said ? <span className="font-medium">{said}</span> : <span><b className="font-semibold">{now.cells.toLocaleString()}</b> <span className="text-muted-foreground">cells</span></span>}
          {now.sum && now.sum.count > 1 && (
            <>
              <span><span className="text-muted-foreground">Total</span> <b className="font-semibold">{formatTabNumberBlock(now.sum.total)}</b></span>
              <span><span className="text-muted-foreground">Average</span> <b className="font-semibold">{formatTabNumberBlock(now.sum.average)}</b></span>
            </>
          )}
          <Button variant="outline" size="sm" className="rounded-full" onClick={() => onCopy(false)}>Copy</Button>
        </div>
      )}
    </>,
    document.body,
  )
}
