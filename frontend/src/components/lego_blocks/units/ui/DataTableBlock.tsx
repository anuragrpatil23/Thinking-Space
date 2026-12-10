import { Fragment, useMemo, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import OverflowMenuButtonBlock from '@/components/lego_blocks/units/ui/OverflowMenuButtonBlock'
import { useTabLayoutBlock } from '@/components/lego_blocks/hooks/useTabLayoutBlock'
import { WORKSPACE_PANEL_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { cn } from '@/lib/utils'

export interface DataTableColumnBlock<T> {
  /** Unique in the table. With no `cell`, also the row's property to show. */
  key: string
  header: string
  /** What the cell shows. Leave out to show `row[key]` as it is. */
  cell?: (row: T) => ReactNode
  /** What the column sorts by. Leave out to sort by `row[key]`; pass `false` for a column that cannot be sorted. */
  sortValue?: ((row: T) => string | number | boolean | null | undefined) | false
  /** Numbers and money go right so their digits line up. */
  align?: 'left' | 'right'
  /** A CSS width such as "120px" or "30%". Leave out to share the space. */
  width?: string
  /** Dropped on a phone, where only the two or three columns that matter fit. */
  hideOnPhone?: boolean
}

type SortDirection = 'asc' | 'desc'

export interface DataTableGroupBlock {
  id: string
  label: string
  /** The dot before the label. Leave out for none. */
  dot?: 'emerald' | 'amber' | 'sky' | 'red' | 'zinc'
}

const GROUP_DOT_CLASS: Record<NonNullable<DataTableGroupBlock['dot']>, string> = {
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  sky: 'bg-sky-500',
  red: 'bg-red-500',
  zinc: 'bg-zinc-400',
}

/**
 * A cell with a second, quieter line under its value: a price and the day it
 * is from, a range and its middle. `tone` colours the first line.
 */
export function TableCellBlock({ primary, secondary, tone }: { primary: ReactNode; secondary?: ReactNode; tone?: 'up' | 'down' | 'warn' | null }) {
  return (
    <span className="block">
      <span className={cn('block', tone === 'up' && 'text-emerald-600 dark:text-emerald-400', tone === 'down' && 'text-red-600 dark:text-red-400', tone === 'warn' && 'text-amber-600 dark:text-amber-400')}>{primary}</span>
      {secondary && <span className="block text-[11px] text-zinc-500 dark:text-zinc-400">{secondary}</span>}
    </span>
  )
}

function rawValue<T>(row: T, key: string): unknown {
  return (row as Record<string, unknown>)[key]
}

function compare(a: unknown, b: unknown): number {
  const emptyA = a === null || a === undefined || a === ''
  const emptyB = b === null || b === undefined || b === ''
  // Rows with nothing in the column go last whichever way it is sorted.
  if (emptyA || emptyB) return emptyA === emptyB ? 0 : emptyA ? 1 : -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' })
}

/**
 * The table for anything with more than three things to compare across rows.
 * Click a header to sort. Clicking a row is for opening it (a SidePanelBlock);
 * anything else a row can do goes in `rowActions`, which shows as a "more"
 * menu at the row's end.
 *
 * It is not for a list of things with one name and one detail each: that is a
 * ListGroupBlock.
 */
export function DataTableBlock<T>({
  rows,
  columns,
  rowKey,
  onRowClick,
  selectedKey,
  rowActions,
  groups,
  groupOf,
  initialSort,
  empty,
  footer,
  dense = false,
  className,
}: {
  rows: T[]
  columns: Array<DataTableColumnBlock<T>>
  rowKey: (row: T) => string
  onRowClick?: (row: T) => void
  /** The row whose panel is open, drawn highlighted. */
  selectedKey?: string | null
  rowActions?: (row: T) => ContextMenuEntryBlock[]
  /** Divides the rows under headings ("● Reading 3"), in this order. Sorting then happens within each group. */
  groups?: DataTableGroupBlock[]
  /** Which group a row is in (the id of one of `groups`). Required with `groups`. */
  groupOf?: (row: T) => string
  initialSort?: { key: string; direction: SortDirection }
  /** Shown in place of the rows when there are none (an EmptyStateBlock). */
  empty?: ReactNode
  /** A last line under the rows, such as totals. */
  footer?: ReactNode
  dense?: boolean
  className?: string
}) {
  const { isPhone } = useTabLayoutBlock()
  const [sort, setSort] = useState<{ key: string; direction: SortDirection } | null>(initialSort ?? null)
  const shown = useMemo(() => columns.filter(column => !(isPhone && column.hideOnPhone)), [columns, isPhone])

  const sorted = useMemo(() => {
    const column = sort ? columns.find(entry => entry.key === sort.key) : null
    if (!sort || !column || column.sortValue === false) return rows
    const read = column.sortValue
    const valueOf = (row: T) => (read ? read(row) : rawValue(row, column.key))
    const direction = sort.direction === 'asc' ? 1 : -1
    return rows
      .map((row, index) => ({ row, index }))
      .sort((a, b) => compare(valueOf(a.row), valueOf(b.row)) * direction || a.index - b.index)
      .map(entry => entry.row)
  }, [rows, columns, sort])

  // Third click on the same header returns to the order the rows came in.
  const cycle = (key: string) => {
    setSort((current) => {
      if (!current || current.key !== key) return { key, direction: 'asc' }
      return current.direction === 'asc' ? { key, direction: 'desc' } : null
    })
  }

  if (rows.length === 0 && empty) return <>{empty}</>

  const pad = dense ? 'px-3.5 py-1.5' : 'px-3.5 py-3'
  const renderRow = (row: T) => {
    const key = rowKey(row)
    const actions = rowActions?.(row) ?? []
    return (
      <tr
        key={key}
        onClick={onRowClick ? () => onRowClick(row) : undefined}
        onKeyDown={onRowClick ? (event) => {
          if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault()
            onRowClick(row)
          }
        } : undefined}
        tabIndex={onRowClick ? 0 : undefined}
        className={cn(
          'border-t border-zinc-200/70 dark:border-zinc-800',
          onRowClick && 'cursor-pointer transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none',
          selectedKey === key && 'bg-muted/70',
        )}
      >
        {shown.map((column) => {
          const value = column.cell ? column.cell(row) : rawValue(row, column.key)
          const blank = value === null || value === undefined || value === ''
          return (
            <td
              key={column.key}
              className={cn(
                pad,
                'align-middle',
                column.align === 'right' && 'text-right tabular-nums',
                blank && 'text-muted-foreground/60',
              )}
            >
              {blank ? '—' : (value as ReactNode)}
            </td>
          )
        })}
        {rowActions && (
          <td className="px-1.5 text-right" onClick={event => event.stopPropagation()}>
            {actions.length > 0 && <OverflowMenuButtonBlock entries={actions} />}
          </td>
        )}
      </tr>
    )
  }


  return (
    <div className={cn('overflow-hidden', WORKSPACE_PANEL_CLASS_BLOCK, className)}>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr>
              {shown.map((column) => {
                const sortable = column.sortValue !== false
                const active = sort?.key === column.key
                return (
                  <th
                    key={column.key}
                    scope="col"
                    style={column.width ? { width: column.width } : undefined}
                    aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined}
                    className={cn(
                      'whitespace-nowrap px-3.5 py-2.5 text-[12px] font-medium text-zinc-500 dark:text-zinc-400',
                      column.align === 'right' ? 'text-right' : 'text-left',
                    )}
                  >
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() => cycle(column.key)}
                        className={cn(
                          'inline-flex items-center gap-1 rounded hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 dark:hover:text-zinc-100',
                          active && 'text-zinc-900 dark:text-zinc-100',
                        )}
                      >
                        {column.header}
                        {active
                          ? (sort.direction === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)
                          : <ArrowUpDown className="h-3 w-3 opacity-40" />}
                      </button>
                    ) : column.header}
                  </th>
                )
              })}
              {rowActions && <th scope="col" className="w-10" aria-label="Actions" />}
            </tr>
          </thead>
          <tbody>
            {groups && groupOf
              ? groups.map((group) => {
                  const members = sorted.filter(row => groupOf(row) === group.id)
                  if (members.length === 0) return null
                  return (
                    <Fragment key={group.id}>
                      <tr>
                        <td colSpan={shown.length + (rowActions ? 1 : 0)} className="px-3.5 pb-1 pt-4 text-[12px] font-medium text-zinc-900 dark:text-zinc-100">
                          <span className="inline-flex items-center gap-2">
                            {group.dot && <span className={cn('h-1.5 w-1.5 rounded-full', GROUP_DOT_CLASS[group.dot])} />}
                            {group.label}
                            <span className="font-normal tabular-nums text-zinc-400">{members.length}</span>
                          </span>
                        </td>
                      </tr>
                      {members.map(renderRow)}
                    </Fragment>
                  )
                })
              : sorted.map(renderRow)}
          </tbody>
        </table>
      </div>
      {footer && (
        <div className="border-t border-border/60 bg-muted/30 px-3.5 py-2 text-[12px] text-muted-foreground">{footer}</div>
      )}
    </div>
  )
}
