import { useMemo } from 'react'
import type { useTableViewBlock } from '@/components/lego_blocks/hooks/units/useTableViewBlock'
import type { TableFilterPartBlock } from '@/components/lego_blocks/units/ui/DataTableFilterPartBlock'
import type { TableFilterSaidBlock } from '@/components/lego_blocks/units/ui/DataTableFiltersOnBlock'
import { filterTableRowsBlock, isTableFilterAllBlock, setTableFilterBlock, TABLE_FILTER_ALL_BLOCK, tableFilterChoicesBlock, tableFilterWordsBlock, type TableRangeBlock } from '@/services/lego_blocks/units/tableFiltersBlock'
import { isTableShareBlock, tableColumnNameBlock, tablePercentBlock, type TableColumnReadBlock, type TableValueColumnBlock } from '@/services/lego_blocks/units/tableValuesBlock'

type Column<T> = TableValueColumnBlock<T> & { formatValue?: (value: number) => string; filterBy?: string; filterLabel?: (value: string) => string; filterValue?: unknown }

/**
 * The shared table's filters as its menus and its line of filters need them:
 * which columns can be filtered and what each is called, what is on in words,
 * and for the column whose menu is open, its values.
 */
export function useTableFiltersBlock<T>({ view, columns, readOf, hasRanges, openKey }: {
  view: ReturnType<typeof useTableViewBlock<T>>
  columns: ReadonlyArray<Column<T>>
  readOf: ReadonlyMap<string, TableColumnReadBlock<T>>
  /** Columns of numbers are filtered by size. */
  hasRanges: boolean
  /** The column whose menu is open: only its values are counted. */
  openKey: string | null
}) {
  const { filterColumns, filters, ranges, all } = view
  const openFilter = openKey === null ? undefined : filterColumns.find(column => column.key === openKey)
  const choices = useMemo(() => (openFilter ? tableFilterChoicesBlock(all, filterColumns, filters, openFilter.key) : undefined), [all, filterColumns, filters, openFilter])

  const choicesTotal = useMemo(() => (openFilter ? filterTableRowsBlock(all, filterColumns, filters, openFilter.key).length : 0), [all, filterColumns, filters, openFilter])

  /** The columns with anything to be filtered by; each is looked through no further than its first filled row. */
  const filterableKeys = useMemo(() => new Set(columns.flatMap(({ key }) => {
    const ticks = filterColumns.find(column => column.key === key)?.filterValue
    const own = readOf.get(key)
    const read = ticks ?? (hasRanges && own?.kind === 'number' ? own.stored : undefined)
    return read && all.some((row) => { const value = read(row); return value !== null && value !== undefined && value !== '' && !(Array.isArray(value) && value.length === 0) }) ? [key] : []
  })), [columns, filterColumns, readOf, hasRanges, all])

  const nameOf = (column: Column<T>) => column.filterBy ?? tableColumnNameBlock(column)
  const sayValue = (key: string) => tableFilterWordsBlock(columns.find(entry => entry.key === key), readOf.get(key)?.kind)
  const isShare = (key: string) => isTableShareBlock(columns.find(entry => entry.key === key)?.formatValue)
  const isRanged = (key: string) => hasRanges && readOf.get(key)?.kind === 'number' && !filterColumns.some(column => column.key === key)
  const setFilter = (key: string, ticked: string[] | null) => view.setFilters(before => setTableFilterBlock(before, key, ticked, tableFilterChoicesBlock(all, filterColumns, {}, key).map(choice => choice.value)))
  const setRange = (key: string, range: TableRangeBlock | null) => view.setRanges(({ [key]: _, ...others }) => (range && (range.more !== undefined || range.less !== undefined) ? { ...others, [key]: range } : others))
  const said = columns.flatMap((column): TableFilterSaidBlock[] => {
    const ticked = filters[column.key]
    const range = ranges[column.key]
    const amount = (value: number) => (isShare(column.key) ? `${tablePercentBlock(value).toLocaleString()}%` : value.toLocaleString())
    const words = [
      isTableFilterAllBlock(ticked) ? 'All' : ticked && (ticked.length > 3 ? `${ticked.length} values` : ticked.map(value => (value === '' ? '(Blanks)' : sayValue(column.key)(value))).join(', ')),
      range?.more !== undefined && `more than ${amount(range.more)}`,
      range?.less !== undefined && `less than ${amount(range.less)}`,
    ].filter(Boolean)
    return words.length ? [{ key: column.key, name: nameOf(column), words: words.join(', ') }] : []
  })
  const partOf = (key: string): TableFilterPartBlock => ({
    choices: key === openKey ? choices : undefined,
    ticked: filters[key] ?? null,
    label: sayValue(key),
    onTick: ticked => setFilter(key, ticked),
    all: { on: isTableFilterAllBlock(filters[key]), count: choicesTotal, onChange: on => setFilter(key, on ? [TABLE_FILTER_ALL_BLOCK] : null) },
    range: ranges[key],
    isShare: isShare(key),
    onRange: isRanged(key) ? range => setRange(key, range) : undefined,
  })
  return { nameOf, sayValue, setFilter, said, partOf, filterableKeys, clear: (key: string) => { setFilter(key, null); setRange(key, null) } }
}
