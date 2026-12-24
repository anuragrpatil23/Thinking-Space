import type { TableSortBlock } from '@/services/lego_blocks/units/dataTableRowsBlock'
import type { TableFiltersBlock, TableRangesBlock } from '@/services/lego_blocks/units/tableFiltersBlock'

// A way of looking at a table that the person gave a name: its filters, what
// it is divided by and its order, on one of the page's own views. Kept with the
// table's layout, on this device. The rows are whatever they are when it is opened.

export interface TableLookedAtBlock {
  /** The page's own view it stands on, where the page has some. */
  view?: string
  filters: TableFiltersBlock
  ranges: TableRangesBlock
  sort: TableSortBlock | null
  group?: string
}
export interface TableKeptViewBlock extends TableLookedAtBlock { id: string; name: string }

const written = ({ view, filters, ranges, sort, group }: TableLookedAtBlock) => JSON.stringify([
  view ?? null,
  Object.keys(filters).sort().map(key => [key, [...filters[key]].sort()]),
  Object.keys(ranges).sort().map(key => [key, ranges[key].more ?? null, ranges[key].less ?? null]),
  sort && [sort.key, sort.direction],
  group ?? null,
])

/** Whether two show the same, in whatever order their values were ticked. */
export const isSameTableViewBlock = (one: TableLookedAtBlock, other: TableLookedAtBlock): boolean => written(one) === written(other)

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** What came out of storage; one that cannot be read whole is left out. */
export function readTableKeptViewsBlock(value: unknown): TableKeptViewBlock[] | undefined {
  if (!Array.isArray(value)) return undefined
  const views = value.flatMap((entry): TableKeptViewBlock[] => {
    if (!isObject(entry)) return []
    const { id, name, view, filters, ranges, sort, group } = entry
    if (typeof id !== 'string' || typeof name !== 'string' || !name) return []
    if (!isObject(filters) || !Object.values(filters).every(list => Array.isArray(list) && list.every(one => typeof one === 'string'))) return []
    if (!isObject(ranges) || !Object.values(ranges).every(range => isObject(range) && [range.more, range.less].every(one => one === undefined || typeof one === 'number'))) return []
    const by = isObject(sort) && typeof sort.key === 'string' && (sort.direction === 'asc' || sort.direction === 'desc') ? { key: sort.key, direction: sort.direction as 'asc' | 'desc' } : null
    return [{ id, name, view: typeof view === 'string' ? view : undefined, filters: filters as TableFiltersBlock, ranges: ranges as TableRangesBlock, sort: by, group: typeof group === 'string' ? group : undefined }]
  })
  return views.length ? views : undefined
}
