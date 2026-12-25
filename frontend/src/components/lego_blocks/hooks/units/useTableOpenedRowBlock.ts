import { useEffect, useMemo, useRef, useState } from 'react'
import type { DataTableAskedBlock } from '@/components/lego_blocks/units/ui/dataTableAskedBlock'

/** The row last opened from a table, while the app runs: the table is often taken away for the row's own page, and comes back anew. */
let last: { place: string; key: string } | null = null

/**
 * Which row the person opened, so that they find it again when they come back: marked softly, and the arrow keys go on
 * from it. The mark goes with the next selection. `place` is what the table's layout is kept under.
 */
export function useTableOpenedRowBlock<T>(asked: DataTableAskedBlock<T>, { enabled, place }: { enabled: boolean; place: string | null }) {
  const [opened, setOpened] = useState(() => (last && last.place === place ? last.key : null))
  const { onRowClick, rowKey } = asked
  const keyOf = useRef(rowKey)
  useEffect(() => { keyOf.current = rowKey })
  const open = useMemo(() => (enabled && onRowClick ? (row: T) => {
    const key = keyOf.current(row)
    last = place === null ? null : { place, key }
    setOpened(key)
    onRowClick(row)
  } : onRowClick), [enabled, onRowClick, place])
  const forget = useMemo(() => () => { last = null; setOpened(null) }, [])
  return { asked: { ...asked, onRowClick: open }, opened: enabled ? opened : null, forget }
}
