import { useMemo, useRef } from 'react'
import type { useTableViewBlock } from '@/components/lego_blocks/hooks/units/useTableViewBlock'
import type { DataTableViewsBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import type { TableSortBlock } from '@/services/lego_blocks/units/dataTableRowsBlock'
import { isSameTableViewBlock, type TableKeptViewBlock, type TableLookedAtBlock } from '@/services/lego_blocks/units/tableKeptViewsBlock'
import type { TableLayoutBlock } from '@/services/lego_blocks/units/tableLayoutBlock'

/**
 * The views the person kept, after the page's own. One is on while the table
 * shows just what it says: a filter more, and it is off, and can be told to
 * take what shows now. Going back to a view of the page clears its filters and
 * brings back the order and the groups of before.
 */
export function useTableKeptViewsBlock<T>({ enabled, view, views, layout, change, sort }: {
  enabled: boolean
  view: ReturnType<typeof useTableViewBlock<T>>
  views?: DataTableViewsBlock<T>
  layout: TableLayoutBlock
  change: (patch: Partial<TableLayoutBlock>) => void
  /** How it is sorted now, also when the page said so. */
  sort: TableSortBlock | null
}) {
  const kept = useMemo(() => (enabled ? layout.kept ?? [] : []), [enabled, layout.kept])
  const now: TableLookedAtBlock = { view: views?.value, filters: view.filters, ranges: view.ranges, sort, group: layout.group }
  const on = kept.find(one => isSameTableViewBlock(one, now))
  const before = useRef<Pick<TableLayoutBlock, 'sort' | 'group'> | null>(null)
  const put = (next: TableKeptViewBlock[]) => change({ kept: next.length ? next : undefined })

  const open = (one: TableKeptViewBlock) => {
    if (!on) before.current = { sort: layout.sort, group: layout.group }
    if (one.view !== undefined && one.view !== views?.value && views?.options.some(option => option.value === one.view)) views.onChange(one.view)
    view.setFilters(one.filters)
    view.setRanges(one.ranges)
    change({ sort: one.sort, group: one.group })
  }
  const leave = () => {
    view.clear()
    if (before.current) change(before.current)
    before.current = null
  }

  return {
    kept,
    on,
    /** There is something to keep that is not kept yet. */
    canKeep: enabled && !on && (Object.keys(view.filters).length > 0 || Object.keys(view.ranges).length > 0 || layout.group !== undefined || layout.sort !== undefined),
    open,
    /** Back to the page's own views, from a kept one. */
    leave,
    keep: (name: string) => {
      // It is on from now: what to go back to is the page's own order.
      before.current ??= { sort: undefined, group: undefined }
      put([...kept, { ...now, name, id: `${Date.now().toString(36)}-${kept.length}` }])
    },
    rename: (id: string, name: string) => put(kept.map(one => (one.id === id ? { ...one, name } : one))),
    update: (id: string) => put(kept.map(one => (one.id === id ? { ...now, id, name: one.name } : one))),
    remove: (id: string) => put(kept.filter(one => one.id !== id)),
  }
}
