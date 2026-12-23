import { useEffect, useLayoutEffect, useRef } from 'react'
import { tableSelectionBoxBlock, type TableSelectionBoxBlock, type TableSelectionStoreBlock } from '@/services/lego_blocks/units/tableSelectionBlock'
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
    const box = at && tableSelectionBoxBlock(at)
    const now = box && latest.current(box)
    // A selected row does not light up under the pointer: the selection would show two colours.
    for (const row of moving.current?.parentElement?.querySelectorAll<HTMLElement>('tr[data-line]') ?? []) row.toggleAttribute('data-in', box !== null && Number(row.dataset.line) >= box.top && Number(row.dataset.line) <= box.bottom)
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
