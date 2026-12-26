import type { DataTablePropsBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'

/**
 * What a page asked of the shared table, with what it left out filled in. One
 * default often hangs on another: a `compact` table has no headings, so nothing
 * to sort by, and nothing to remember.
 */
export function dataTableAskedBlock<T>({
  rowAlign = 'middle',
  countsTotalRows = false,
  countsTopRows = false,
  foldGroups = false,
  compact = false,
  headings = !compact,
  sortable = headings,
  cells = !compact,
  layoutId = headings ? undefined : false,
  chart = true,
  exports = true,
  phone = cells ? 'cards' : 'table',
  dense = compact,
  bare = compact,
  pinFirstColumn = false,
  pinColumns = pinFirstColumn ? 1 : 0,
  scrollsInParent = false,
  inText = false,
  naturalWidth = false,
  groupStyle = 'heading',
  ...asked
}: DataTablePropsBlock<T>) {
  return { ...asked, rowAlign, countsTotalRows, countsTopRows, foldGroups, compact, headings, sortable, cells, layoutId, chart, exports, phone, dense, bare, pinColumns, scrollsInParent, inText, naturalWidth, groupStyle }
}

export type DataTableAskedBlock<T> = ReturnType<typeof dataTableAskedBlock<T>>
