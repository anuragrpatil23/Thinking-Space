import { useLayoutEffect, useState } from 'react'
import type { TableColumnsBlock } from '@/components/lego_blocks/hooks/units/useTableColumnsBlock'
import type { DataTableAskedBlock } from '@/components/lego_blocks/units/ui/dataTableAskedBlock'
import type { DataTableRefsBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import { pinnedColumnLeftsBlock } from '@/services/lego_blocks/units/dataTableRowsBlock'

/**
 * How far from the left each pinned column of the shared table stays: as many
 * as the page or the person asked for and leave room for the rest. One lies at 0; more
 * are measured.
 */
export function useTablePinsBlock<T>({ asked, columns, refs }: { asked: DataTableAskedBlock<T>; columns: TableColumnsBlock<T>; refs: DataTableRefsBlock }): { wanted: number; lefts: number[] } {
  const [measured, setMeasured] = useState<number[]>([0])
  const { box, heads } = refs
  const { rows } = asked
  const { shownKeys, layout, hasOwnPins } = columns
  const wanted = columns.isCards ? 0 : Math.min(columns.pinned, columns.shown.length)
  useLayoutEffect(() => {
    const element = box.current
    if (wanted < 2 || !element) return
    const measure = () => setMeasured((before) => {
      const next = pinnedColumnLeftsBlock(heads.current.slice(0, wanted).map(cell => cell?.offsetWidth ?? 0), element.clientWidth, hasOwnPins)
      return next.join() === before.join() ? before : next
    })
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [box, heads, wanted, hasOwnPins, shownKeys, rows, layout.widths])
  return { wanted, lefts: wanted === 0 ? [] : wanted === 1 ? [0] : measured }
}
