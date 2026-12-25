import { readTableKeptViewsBlock, type TableKeptViewBlock } from '@/services/lego_blocks/units/tableKeptViewsBlock'
import type { TableSortBlock } from '@/services/lego_blocks/units/dataTableRowsBlock'

// How a person has set out a table: the order of its columns, which are hidden,
// how wide each is, and what it is sorted by. A view setting, kept on this
// device beside a side pane's width; the files know nothing of it.

export interface TableLayoutBlock {
  /** Column keys in the person's order. Columns the table gained since are put where the table has them. */
  order?: string[]
  hidden?: string[]
  /** Kept in view at the left while the rest scrolls, beside the ones the page keeps there. */
  pinned?: string[]
  /** In pixels, by column key. */
  widths?: Record<string, number>
  sort?: TableSortBlock | null
  /** How large it is drawn, in percent. */
  size?: number
  /** Which of the page's own looks it is in; none for the table itself. */
  look?: string
  /** What the rows are divided by (tableGroupingBlock); '' for nothing. None is what the table came with. */
  group?: string
  /** The column whose values stand over the table with how many rows each has. */
  counts?: string
  /** Views the person gave a name. */
  kept?: TableKeptViewBlock[]
}

export const TABLE_SIZE_BLOCK = { usual: 100, least: 70, most: 200, step: 10 }

export const TABLE_COLUMN_MIN_WIDTH_BLOCK = 56
/** For a column with no width of its own in a table the person has set widths in. */
export const TABLE_COLUMN_WIDTH_BLOCK = 160

/** The columns as the person has them. The first `fixed` stay where they are and are never hidden; the ones they keep in view follow. */
export function laidOutColumnsBlock<C extends { key: string }>(columns: readonly C[], layout: TableLayoutBlock, fixed: number): C[] {
  const first = columns.slice(0, fixed)
  let rest = columns.slice(fixed)
  if (layout.order) {
    const place = new Map(layout.order.map((key, at) => [key, at]))
    let last = -1
    const placed = rest.map((column, at) => {
      // A column the kept order does not know goes after the one it follows here.
      last = place.get(column.key) ?? last
      return { column, place: last, at }
    })
    rest = placed.sort((a, b) => a.place - b.place || Number(place.has(b.column.key)) - Number(place.has(a.column.key)) || a.at - b.at).map(entry => entry.column)
  }
  const [hidden, pinned] = [new Set(layout.hidden), new Set(layout.pinned)]
  rest = rest.filter(column => !hidden.has(column.key))
  return [...first, ...rest.filter(column => pinned.has(column.key)), ...rest.filter(column => !pinned.has(column.key))]
}

/** The order after dropping a column before another; `before` null puts it last. */
export function moveTableColumnBlock(keys: readonly string[], key: string, before: string | null): string[] {
  const rest = keys.filter(entry => entry !== key)
  const at = before === null ? rest.length : rest.indexOf(before)
  return [...rest.slice(0, at < 0 ? rest.length : at), key, ...rest.slice(at < 0 ? rest.length : at)]
}

/** A table's own name when its tab gave none: where it is and what columns it has. */
export function tableLayoutIdBlock(place: string, keys: readonly string[]): string {
  return `${place}|${[...keys].sort().join(',')}`
}

/** What came out of storage, with anything that is not a layout left out. */
export function readTableLayoutBlock(value: unknown): TableLayoutBlock {
  if (!value || typeof value !== 'object') return {}
  const { order, hidden, pinned, widths, sort, size, look, group, counts, kept } = value as Record<string, unknown>
  const words = (list: unknown) => (Array.isArray(list) && list.every(entry => typeof entry === 'string') ? list as string[] : undefined)
  const by = sort as TableSortBlock | null | undefined
  return {
    order: words(order),
    hidden: words(hidden),
    pinned: words(pinned),
    widths: widths && typeof widths === 'object' && Object.values(widths).every(width => typeof width === 'number' && width > 0) ? widths as Record<string, number> : undefined,
    sort: by === null || (typeof by?.key === 'string' && (by.direction === 'asc' || by.direction === 'desc')) ? by : undefined,
    size: typeof size === 'number' && size >= TABLE_SIZE_BLOCK.least && size <= TABLE_SIZE_BLOCK.most ? size : undefined,
    look: typeof look === 'string' ? look : undefined,
    group: typeof group === 'string' ? group : undefined,
    counts: typeof counts === 'string' ? counts : undefined,
    kept: readTableKeptViewsBlock(kept),
  }
}
