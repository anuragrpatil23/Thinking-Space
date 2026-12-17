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
  /** Hover text on the header: what the column means, or what it sorts by. */
  headerTitle?: string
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
  /** Extra classes for this column's cells: `max-w-0` with a `truncate` inside, `whitespace-nowrap`. */
  className?: string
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

// A pinned first column: its cells are opaque so the rest slides under them,
// with an edge shadow once the table has scrolled. A full-width cell (a group
// band) is not pinned. Rows tint on hover, so the pinned cell follows.
// Written out in full: Tailwind only builds classes it finds whole in the source.
const PINNED_FIRST_COLUMN_CLASS = cn(
  '[&_tr>*:first-child:not([colspan])]:sticky [&_tr>*:first-child:not([colspan])]:left-0 [&_tr>*:first-child:not([colspan])]:z-[1]',
  '[&_tr>*:first-child:not([colspan])]:bg-card [&_tr>*:first-child:not([colspan])]:transition-shadow',
  '[&[data-scrolled=true]_tr>*:first-child:not([colspan])]:shadow-edge',
)
// The pinned cell is opaque, so a pinned table's hover is a solid tint across the row.
const PINNED_ROW_CLASS = 'hover:bg-muted focus-visible:bg-muted [&:hover>td:first-child]:bg-muted [&:focus-visible>td:first-child]:bg-muted'

/**
 * A cell with a second, quieter line under its value: a price and the day it
 * is from, a range and its middle. `tone` colours the first line.
 */
export function TableCellBlock({ primary, secondary, tone }: { primary: ReactNode; secondary?: ReactNode; tone?: 'up' | 'down' | 'warn' | null }) {
  return (
    <span className="block">
      <span className={cn('block', tone === 'up' && 'text-success', tone === 'down' && 'text-destructive', tone === 'warn' && 'text-warning')}>{primary}</span>
      {secondary && <span className="block text-caption text-muted-foreground">{secondary}</span>}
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
  onRowContextMenu,
  rowClassName,
  selectedKey,
  rowActions,
  groups,
  groupOf,
  initialSort,
  empty,
  footer,
  dense = false,
  pinFirstColumn = false,
  scrollsInParent = false,
  tableWidth,
  groupStyle = 'heading',
  className,
}: {
  rows: T[]
  columns: Array<DataTableColumnBlock<T>>
  rowKey: (row: T) => string
  onRowClick?: (row: T) => void
  /** Right-click on a row, at the pointer: for a page that opens its own menu there. */
  onRowContextMenu?: (row: T, x: number, y: number) => void
  /** Extra classes for one row: a glow on the row just returned to. */
  rowClassName?: (row: T) => string | false | null | undefined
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
  /**
   * Keeps the first column in place while the rest scrolls sideways under it,
   * for a table wider than its panel (a name or date that must stay in view).
   */
  pinFirstColumn?: boolean
  /** The table sits in something that scrolls it already (a zoom surface): it does not scroll on its own, and a pinned column sticks to that. */
  scrollsInParent?: boolean
  /**
   * A set width for a wide table, such as "max(100%, 1100px)": the columns keep
   * their `width`, the one without takes the rest, and the panel scrolls
   * instead of squeezing them.
   */
  tableWidth?: string
  /** `heading`: a label with a dot and a count. `band`: a quiet full-width strip, for runs of rows by day. */
  groupStyle?: 'heading' | 'band'
  className?: string
}) {
  const [scrolled, setScrolled] = useState(false)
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
        onContextMenu={onRowContextMenu ? (event) => {
          event.preventDefault()
          onRowContextMenu(row, event.clientX, event.clientY)
        } : undefined}
        tabIndex={onRowClick ? 0 : undefined}
        className={cn(
          'border-t border-border/70',
          onRowClick && 'cursor-pointer transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none',
          selectedKey === key && 'bg-muted/70',
          onRowClick && pinFirstColumn && PINNED_ROW_CLASS,
          rowClassName?.(row),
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
                column.className,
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
    <div className={cn(!scrollsInParent && 'overflow-hidden', WORKSPACE_PANEL_CLASS_BLOCK, className)}>
      <div
        data-scrolled={scrolled}
        onScroll={pinFirstColumn ? (event) => {
          const next = event.currentTarget.scrollLeft > 0
          if (next !== scrolled) setScrolled(next)
        } : undefined}
        className={cn(!scrollsInParent && 'overflow-x-auto', pinFirstColumn && PINNED_FIRST_COLUMN_CLASS)}
      >
        <table className={cn('border-collapse text-body', tableWidth ? 'table-fixed' : 'w-full')} style={tableWidth ? { width: tableWidth } : undefined}>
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
                    title={column.headerTitle}
                    aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined}
                    className={cn(
                      'whitespace-nowrap px-3.5 py-2.5 text-label font-medium text-muted-foreground',
                      column.align === 'right' ? 'text-right' : 'text-left',
                    )}
                  >
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() => cycle(column.key)}
                        className={cn(
                          'inline-flex items-center gap-1 rounded hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40',
                          active && 'text-foreground',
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
                        {groupStyle === 'band' ? (
                          <td colSpan={shown.length + (rowActions ? 1 : 0)} className="border-t border-border/70 bg-muted/70 py-1.5 text-caption font-medium text-muted-foreground">
                            {/* The label stays at the left edge while the table scrolls sideways. */}
                            <span className="sticky left-0 inline-block px-3.5">{group.label}</span>
                          </td>
                        ) : (
                        <td colSpan={shown.length + (rowActions ? 1 : 0)} className="px-3.5 pb-1 pt-4 text-label font-medium text-foreground">
                          <span className="inline-flex items-center gap-2">
                            {group.dot && <span className={cn('h-1.5 w-1.5 rounded-full', GROUP_DOT_CLASS[group.dot])} />}
                            {group.label}
                            <span className="font-normal tabular-nums text-muted-foreground/70">{members.length}</span>
                          </span>
                        </td>
                        )}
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
        <div className="border-t border-border/60 bg-muted/30 px-3.5 py-2 text-label text-muted-foreground">{footer}</div>
      )}
    </div>
  )
}
