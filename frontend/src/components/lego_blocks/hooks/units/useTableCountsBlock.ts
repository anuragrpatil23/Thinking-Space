import { useMemo } from 'react'
import type { useTableFiltersBlock } from '@/components/lego_blocks/hooks/units/useTableFiltersBlock'
import type { useTableKeptViewsBlock } from '@/components/lego_blocks/hooks/units/useTableKeptViewsBlock'
import type { useTableViewBlock } from '@/components/lego_blocks/hooks/units/useTableViewBlock'
import type { DataTableViewsBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import { tableFilterChoicesBlock, type TableFiltersBlock } from '@/services/lego_blocks/units/tableFiltersBlock'
import type { TableLayoutBlock } from '@/services/lego_blocks/units/tableLayoutBlock'

/** A column with more values than this is a list, not a row of counts. */
const MOST = 8
const NONE: TableFiltersBlock = {}

/**
 * The counts over the table's left corner: how many rows each view the person
 * kept has now, and each value of the one column they asked to see counted. A
 * count is a filter: a press shows its rows. They follow the rows, never the
 * filters that are on, so they stay the same while one looks around.
 */
export function useTableCountsBlock<T>({ enabled, view, kept, views, layout, change, filters }: {
  enabled: boolean
  view: ReturnType<typeof useTableViewBlock<T>>
  kept: ReturnType<typeof useTableKeptViewsBlock<T>>
  views?: DataTableViewsBlock<T>
  layout: TableLayoutBlock
  change: (patch: Partial<TableLayoutBlock>) => void
  filters: ReturnType<typeof useTableFiltersBlock<T>>
}) {
  const { all, filterColumns, countOf } = view
  const now = views?.value
  const rowsOf = views?.rowsOf
  const ofKept = useMemo(() => new Map(kept.kept.map((one): [string, number | undefined] => {
    const isElsewhere = one.view !== undefined && one.view !== now
    // The rows of a view of the page that is not on are only known if the page can say them: no count, never a wrong one.
    return [one.id, isElsewhere && !rowsOf ? undefined : countOf(isElsewhere && rowsOf ? rowsOf(one.view!) : null, one.filters, one.ranges)]
  })), [kept.kept, now, rowsOf, countOf])

  const key = enabled ? layout.counts : undefined
  const valuesOf = useMemo(() => (wanted: string) => tableFilterChoicesBlock(all, filterColumns, NONE, wanted).map(choice => choice.value), [all, filterColumns])
  const values = useMemo(() => {
    if (key === undefined) return []
    const found = valuesOf(key)
    return found.length > MOST ? [] : found.map(value => ({ value, count: countOf(null, { [key]: [value] }, {}) }))
  }, [key, valuesOf, countOf])
  const total = useMemo(() => (kept.kept.length > 0 && !views ? countOf(null, NONE, {}) : undefined), [kept.kept.length, views, countOf])

  const ticked = key === undefined ? undefined : view.filters[key]
  return {
    ofKept,
    /** Every row, for the "All" of a table whose page has no views of its own. */
    total,
    /** The values of one column, each with its count. */
    values: values.map(({ value, count }) => ({
      value, count, label: value === '' ? '(Blanks)' : filters.sayValue(key!)(value),
      on: !kept.on && ticked?.length === 1 && ticked[0] === value,
    })),
    pick: (value: string, isOn: boolean) => { if (key !== undefined) filters.setFilter(key, isOn ? null : [value]) },
    hide: () => change({ counts: undefined }),
    /** For a heading's menu: whether its values are counted now, and how to change it. Nothing where there are too many, or one. */
    toggleOf: (wanted: string) => {
      if (!enabled || !filterColumns.some(column => column.key === wanted)) return undefined
      const isOn = wanted === key
      if (!isOn) { const { length } = valuesOf(wanted); if (length < 2 || length > MOST) return undefined }
      return { isOn, toggle: () => change({ counts: isOn ? undefined : wanted }) }
    },
  }
}

export type TableCountsBlock = Pick<ReturnType<typeof useTableCountsBlock>, 'ofKept' | 'total' | 'values' | 'pick' | 'hide'>
