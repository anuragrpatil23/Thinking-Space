import { memo, type ReactNode } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { TABLE_ROW_TONE_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/DataTableRowBlock'
import type { DataTableColumnBlock, DataTableRowPlaceBlock, DataTableRowToneBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import OverflowMenuButtonBlock from '@/components/lego_blocks/units/ui/OverflowMenuButtonBlock'
import type { TableSortBlock } from '@/services/lego_blocks/units/dataTableRowsBlock'
import type { TableColumnKindBlock } from '@/services/lego_blocks/units/tableValuesBlock'
import { cn } from '@/lib/utils'
import { SELECTED_ITEM_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'

/** More than this under a name is not read at a glance: a long press shows the rest. */
const FACTS = 6

/** Which column stands where on a card: the name, what is beside it, and the line under them. */
export interface TableCardPlacesBlock<T> {
  name: DataTableColumnBlock<T>
  corner: DataTableColumnBlock<T> | null
  /** What the corner is, for before a bare figure (`isBare`). None for a corner the tab chose: it says itself what it is. */
  cornerLabel: string | null
  facts: Array<{ column: DataTableColumnBlock<T>; label: string | null }>
  /** Columns there was no room for. */
  left: number
}

export function tableCardPlacesBlock<T>(columns: Array<DataTableColumnBlock<T>>, { opensFrom, kindOf, nameOf }: {
  opensFrom?: string
  kindOf: (key: string) => TableColumnKindBlock
  nameOf: (column: DataTableColumnBlock<T>) => string
}): TableCardPlacesBlock<T> {
  const name = columns.find(column => column.key === opensFrom) ?? columns[0]
  const others = columns.filter(column => column !== name)
  const corner = others.find(column => column.phoneCorner) ?? others.find(column => column.align === 'right') ?? null
  const rest = others.filter(column => column !== corner)
  return {
    name,
    corner,
    cornerLabel: corner && !corner.phoneCorner ? nameOf(corner) : null,
    // Words say themselves what they are ("Long bed"); a figure or a day alone does not.
    facts: rest.slice(0, FACTS).map(column => ({ column, label: kindOf(column.key) === 'text' && column.align !== 'right' ? null : nameOf(column) })),
    left: Math.max(0, rest.length - FACTS),
  }
}

/** Words or a figure and nothing more. What a tab draws itself (two lines, a gain with its colour) has its own way of saying what it is. */
const isBare = (drawn: ReactNode): boolean => typeof drawn === 'string' || typeof drawn === 'number'

/** As DataTableRowSpecBlock: one object for the whole table, so that scrolling draws no card again. */
export interface DataTableCardSpecBlock<T> {
  places: TableCardPlacesBlock<T>
  grouped: boolean
  rowTone?: (row: T) => DataTableRowToneBlock | null | undefined
  rowNote?: (row: T, isOpen: boolean) => ReactNode
  rowPanel?: (row: T, isOpen: boolean) => ReactNode
  rowClassName?: (row: T) => string | false | null | undefined
  rowActions?: (row: T) => ContextMenuEntryBlock[]
  onRowClick?: (row: T) => void
  rowOpens?: (row: T) => boolean
  onRowContextMenu?: (row: T, x: number, y: number) => void
  /** Shows every column of a line, the hidden ones too. */
  onLook: (line: number, card: Element) => void
  onFold: (key: string) => void
  foldsBy?: (row: T) => 'row' | 'arrow'
}

function DataTableCard<T>({ spec, row, rowId, depth, folds, open, line, position, isPicked, isLeading }: {
  spec: DataTableCardSpecBlock<T>
  row: T
  rowId: string
  /** A card under another is set in, with a line down its side. */
  depth: number
  folds: boolean
  open: boolean
  line: number
  position: number
  isPicked: boolean
  isLeading: boolean
}) {
  const { places, rowActions, onRowClick, onRowContextMenu, onLook } = spec
  const byArrow = folds && spec.foldsBy?.(row) === 'arrow'
  // The card itself is set in: the name's cell is told only whether it folds.
  const place: DataTableRowPlaceBlock = { depth: 0, folds, open, position, grouped: spec.grouped, onFold: byArrow ? () => spec.onFold(rowId) : undefined }
  const onOpen = folds && !byArrow ? () => spec.onFold(rowId) : onRowClick && spec.rowOpens?.(row) !== false ? () => onRowClick(row) : null
  const drawn = (column: DataTableColumnBlock<T>): ReactNode => {
    const value = column.cell ? column.cell(row, place) : (row as Record<string, ReactNode>)[column.key]
    return value === undefined || value === '' ? null : value
  }
  /** What a cell does when it is pressed, it does here too. */
  const pressed = (column: DataTableColumnBlock<T>, className: string, words: ReactNode) => {
    const own = column.onCellClick?.(row)
    return <span key={column.key} className={className} onClick={own ? (event) => { event.stopPropagation(); own() } : undefined}>{words}</span>
  }
  const corner = places.corner && drawn(places.corner)
  const cornerLabel = isBare(corner) ? places.cornerLabel : null
  const facts = places.facts.flatMap(({ column, label }) => {
    const words = drawn(column)
    return words === null ? [] : [pressed(column, 'ltm-table-fact min-w-0 max-w-full truncate', <>{label && `${label} `}<span className={cn(label && 'tabular-nums text-foreground')}>{words}</span></>)]
  })
  const note = spec.rowNote?.(row, open)
  const panel = spec.rowPanel?.(row, open)
  const actions = rowActions?.(row) ?? []
  const tone = spec.rowTone?.(row)
  return (
    <tr
      data-line={line}
      data-table-card=""
      aria-selected={isPicked || undefined}
      tabIndex={0}
      aria-expanded={folds ? open : undefined}
      onClick={event => (onOpen ? onOpen() : onLook(line, event.currentTarget))}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return
        event.preventDefault()
        if (onOpen && event.key === 'Enter') onOpen()
        else onLook(line, event.currentTarget)
      }}
      onContextMenu={(event) => {
        event.preventDefault()
        if (onRowContextMenu) onRowContextMenu(row, event.clientX, event.clientY)
        else onLook(line, event.currentTarget)
      }}
      className={cn(
        'border-t border-border/70 transition-colors first:border-t-0 active:bg-muted focus-visible:bg-muted focus-visible:outline-none',
        tone && TABLE_ROW_TONE_CLASS_BLOCK[tone],
        isPicked && SELECTED_ITEM_CLASS_BLOCK,
        isLeading && 'opacity-70',
        spec.rowClassName?.(row),
      )}
    >
      <td className="px-4 py-3 align-top" style={depth > 0 ? { paddingLeft: 16 + depth * 14, boxShadow: `inset ${2 + (depth - 1) * 14}px 0 0 hsl(var(--border) / 0.5)` } : undefined}>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1 break-words text-body font-semibold">{pressed(places.name, '', drawn(places.name) ?? '—')}</div>
          {corner !== null && places.corner && pressed(places.corner, cn('shrink-0 text-right text-body tabular-nums', cornerLabel && 'flex max-w-[45%] items-baseline gap-1.5'), cornerLabel
            ? <><span className="min-w-0 truncate text-label text-muted-foreground">{cornerLabel}</span><span className="shrink-0">{corner}</span></>
            : corner)}
          {actions.length > 0 && <div className="-my-1.5 -mr-2 shrink-0" onClick={event => event.stopPropagation()}><OverflowMenuButtonBlock entries={actions} /></div>}
        </div>
        {(facts.length > 0 || places.left > 0) && (
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-label text-muted-foreground">
            {facts}
            {places.left > 0 && <span>{places.left} more</span>}
          </div>
        )}
        {note && (
          <div
            className="mt-1 text-caption text-muted-foreground empty:hidden"
            // What is pressed in the note is not the card.
            onClick={(event) => { if ((event.target as Element).closest('button, a, input, textarea, [contenteditable]')) event.stopPropagation() }}
          >
            {note}
          </div>
        )}
        {panel && <div className="mt-2 select-text" onClick={event => event.stopPropagation()}>{panel}</div>}
      </td>
    </tr>
  )
}

/**
 * One row of the shared table on a phone: its name, one thing beside it, and
 * the few others in a line under them. Still a row of a table, so that a screen
 * reader counts them.
 */
export const DataTableCardBlock = memo(DataTableCard) as typeof DataTableCard

/** The headings of a phone's table: a line that scrolls sideways, each opening its sort and filter. */
export function DataTableCardHeadBlock<T>({ columns, nameOf, sort, filteredKeys, menuKey, onMenu }: {
  columns: Array<DataTableColumnBlock<T>>
  nameOf: (column: DataTableColumnBlock<T>) => string
  sort: TableSortBlock | null
  filteredKeys: ReadonlySet<string>
  menuKey: string | null
  onMenu: (column: DataTableColumnBlock<T>, anchor: Element) => void
}) {
  return (
    <div role="group" aria-label="Sort and filter" className="ltm-table-line border-b border-border/70 px-3 py-2.5">
      {columns.map(column => (
        <ChipBlock
          key={column.key}
          menu
          size="sm"
          on={filteredKeys.has(column.key)}
          aria-label={`${nameOf(column)}: sort and filter${filteredKeys.has(column.key) ? ' (filtered)' : ''}`}
          aria-haspopup="dialog"
          aria-expanded={menuKey === column.key}
          icon={sort?.key === column.key ? (sort.direction === 'asc' ? ArrowUp : ArrowDown) : undefined}
          onClick={event => onMenu(column, event.currentTarget)}
        >
          {nameOf(column)}
        </ChipBlock>
      ))}
    </div>
  )
}
