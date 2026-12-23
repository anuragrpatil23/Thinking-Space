import { Button } from '@/components/lego_blocks/units/ui/button'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'
import { SearchFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import type { DataTableColumnBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import type { ReactNode } from 'react'

export interface TableFilterSaidBlock { key: string; name: string; words: string }

/**
 * The line above the shared table's card: Find and Columns for a table long enough to
 * need them, and, on any table, what it is filtered by.
 */
export function DataTableToolsBlock({ find, onFind, onColumns, filters, onClear, onClearAll, shown, total, seen, word = 'rows', isChart, isPhone = false, onSide }: {
  find: string
  onFind?: (words: string) => void
  onColumns?: (anchor: Element) => void
  filters: TableFilterSaidBlock[]
  onClear: (key: string) => void
  onClearAll: () => void
  shown: number
  total: number
  /** With nothing narrowed: the rows, and those unfolded under them. */
  seen: number
  /** What they are: "plants". */
  word?: string
  isChart: boolean
  /** Find takes the whole line. */
  isPhone?: boolean
  /** Turns the card to its table or its chart. */
  onSide?: (side: 'table' | 'chart') => void
}) {
  const isNarrowed = filters.length > 0 || find.trim() !== ''
  return (
    <div data-table-tools="" className="mb-3 flex flex-wrap items-center gap-2 text-label">
      {onFind && <SearchFieldBlock value={find} onChange={onFind} placeholder="Find in the table" className={isPhone ? 'max-w-none' : 'w-[220px]'} />}
      {filters.map(filter => (
        <ChipBlock key={filter.key} on size="sm" onRemove={() => onClear(filter.key)} removeLabel={`Clear the filter on ${filter.name}`}>
          {filter.name}: {filter.words}
        </ChipBlock>
      ))}
      <span className="flex-1" />
      <span className="tabular-nums text-muted-foreground">{isNarrowed ? `${shown.toLocaleString()} of ${total.toLocaleString()}` : seen.toLocaleString()} {word}</span>
      {isNarrowed && <Button variant="link" size="sm" onClick={onClearAll}>Clear all</Button>}
      {onColumns && <Button variant="outline" size="sm" onClick={event => onColumns(event.currentTarget)}>Columns</Button>}
      {onSide && <WorkspaceSegmentedBlock ariaLabel="Show as" value={isChart ? 'chart' : 'table'} onChange={onSide} options={[{ value: 'table', label: 'Table' }, { value: 'chart', label: 'Chart' }]} />}
    </div>
  )
}

/** Space on a row: all its columns, the hidden ones too, without leaving the table. */
export function DataTableLookBlock<T>({ row, columns, nameOf, anchor, onOpen, onClose }: {
  row: T
  columns: Array<DataTableColumnBlock<T>>
  nameOf: (column: DataTableColumnBlock<T>) => string
  anchor: Element
  onOpen?: () => void
  onClose: () => void
}) {
  const drawn = (column: DataTableColumnBlock<T>): ReactNode => {
    const value = column.cell ? column.cell(row, { depth: 0, folds: false, open: true, position: 1, grouped: false }) : (row as Record<string, ReactNode>)[column.key]
    return value === null || value === undefined || value === '' ? '—' : value
  }
  return (
    <PopoverBlock anchor={anchor} onClose={onClose} label="Quick look" width={Math.min(400, window.innerWidth - 24)} align="center" focusIn="never" maxHeight={() => Math.min(520, window.innerHeight * 0.7)} className="rounded-panel p-4">
      <div className="mb-3 flex items-start gap-3">
        <div className="min-w-0 flex-1 text-title font-semibold">{drawn(columns[0])}</div>
        {onOpen && <Button variant="outline" size="sm" onClick={onOpen}>Open</Button>}
      </div>
      <dl className="grid grid-cols-[120px_minmax(0,1fr)] gap-x-3 gap-y-2 text-body">
        {columns.slice(1).map(column => (
          <div key={column.key} className="contents">
            <dt className="text-muted-foreground">{nameOf(column)}</dt>
            <dd className="min-w-0 break-words">{drawn(column)}</dd>
          </div>
        ))}
      </dl>
    </PopoverBlock>
  )
}
