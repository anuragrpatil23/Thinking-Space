import { drawnTableCellBlock } from '@/services/lego_blocks/units/tableCellDrawnBlock'
import { heldRowNameBlock, HoldActionsBlock } from '@/components/lego_blocks/units/ui/HoldActionsBlock'
import { memo, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import CursorTooltipBlock from '@/components/lego_blocks/units/CursorTooltipBlock'
import type { DayStyleBlock } from '@/services/lego_blocks/units/dayStyleBlock'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import OverflowMenuButtonBlock from '@/components/lego_blocks/units/ui/OverflowMenuButtonBlock'
import type { DataTableColumnBlock, DataTableRowPlaceBlock, DataTableRowToneBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import type { TableCardOfBlock } from '@/components/lego_blocks/units/tableMadeOfBlock'
import { isTableCellChangedBlock, pressTableRowBlock } from '@/components/lego_blocks/units/tableCellPressBlock'
import { MadeOfNumberBlock } from '@/components/lego_blocks/units/ui/MadeOfStepsBlock'
import { cn } from '@/lib/utils'
import { SELECTED_ITEM_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'

// Solid tints, mixed into the panel's own colour: a pinned cell takes its
// row's background, and the rest of the row slides under it.
export const TABLE_ROW_TONE_CLASS_BLOCK: Record<DataTableRowToneBlock, string> = {
  info: 'bg-[color-mix(in_srgb,hsl(var(--card))_92%,hsl(var(--info)))] [&:hover:not([data-in],:has(>:is([data-edit],[data-own-press]):hover))]:bg-[color-mix(in_srgb,hsl(var(--card))_86%,hsl(var(--info)))]',
  good: 'bg-[color-mix(in_srgb,hsl(var(--card))_91%,hsl(var(--success)))] [&:hover:not([data-in],:has(>:is([data-edit],[data-own-press]):hover))]:bg-[color-mix(in_srgb,hsl(var(--card))_85%,hsl(var(--success)))]',
  warn: 'bg-[color-mix(in_srgb,hsl(var(--card))_91%,hsl(var(--warning)))] [&:hover:not([data-in],:has(>:is([data-edit],[data-own-press]):hover))]:bg-[color-mix(in_srgb,hsl(var(--card))_85%,hsl(var(--warning)))]',
  quiet: 'text-muted-foreground',
}

export const TABLE_TIP_CLASS_BLOCK = 'max-w-none border-border bg-card/95 text-foreground shadow-black/10 dark:border-border dark:shadow-black/40'

/** Where a pinned column stands: DataTableBlock measures it and says it once, on the table. */
export const tablePinStyleBlock = (index: number, pins: number): CSSProperties | undefined => (index < pins ? { left: `var(--table-pin-${index}, 0px)` } : undefined)

/**
 * All that a row's drawing hangs on besides the row. One object for the whole
 * table, new only when the page says something new: scrolling, selecting,
 * widening and opening a menu keep it, and so draw no row again.
 */
export interface DataTableRowSpecBlock<T> {
  /** How days are written. No cell reads it from here: a new one makes a new spec, which draws the rows again. */
  dayStyle: DayStyleBlock
  columns: Array<DataTableColumnBlock<T>>
  rowTitle?: (row: T) => string | undefined
  rowTone?: (row: T) => DataTableRowToneBlock | null | undefined
  rowNote?: (row: T, isOpen: boolean) => ReactNode
  rowPanel?: (row: T, isOpen: boolean) => ReactNode
  rowClassName?: (row: T) => string | false | null | undefined
  rowAlign: 'middle' | 'top'
  rowActions?: (row: T) => ContextMenuEntryBlock[]
  onRowClick?: (row: T) => void
  rowOpens?: (row: T) => boolean
  /** The tab has entries of its own for a row's menu. */
  hasMenu: boolean
  /** Opens a row's menu where no cell does (`DataTableBoxBlock`). */
  onMenu?: (line: number, event: MouseEvent) => void
  /** Shows what a figure is made of. */
  onMadeOf: (of: TableCardOfBlock, anchor: Element) => void
  /** Folds a row, by its key. */
  onFold: (key: string) => void
  foldsBy?: (row: T) => 'row' | 'arrow'
  /** Cells are selected, and this column names the row. -1: none are, and the row is pressed whole. */
  nameAt: number
  /** Cells whose column allows it can be changed, and are selected by a press; any other opens the row. */
  canChange: boolean
  pad: string
  pins: number
  grouped: boolean
  isCompact: boolean
  /** The table is part of a text that is read. */
  inText: boolean
}

interface DataTableRowProps<T> {
  spec: DataTableRowSpecBlock<T>
  row: T
  rowId: string
  depth: number
  folds: boolean
  open: boolean
  /** Its number among the table's lines (groups' lines too), for a selection. */
  line: number
  /** Its number among the rows. */
  position: number
  isPicked: boolean
  /** No match itself, only what a match sits under: quiet. */
  isLeading: boolean
  /** The columns drawn, past the pinned ones: all, unless the table has many. */
  from: number
  to: number
}

function DataTableRow<T>({ spec, row, rowId, depth, folds, open, line, position, isPicked, isLeading, from, to }: DataTableRowProps<T>) {
  const { columns, pad, pins, nameAt, rowActions, onRowClick, onMenu } = spec
  const byArrow = folds && spec.foldsBy?.(row) === 'arrow'
  const place: DataTableRowPlaceBlock = { depth, folds, open, position, grouped: spec.grouped, onFold: byArrow ? () => spec.onFold(rowId) : undefined }
  const actions = rowActions?.(row) ?? []
  const onOpen = folds && !byArrow ? () => spec.onFold(rowId) : onRowClick && spec.rowOpens?.(row) !== false ? () => onRowClick(row) : undefined
  const isWhole = nameAt < 0
  const isEdited = (column: DataTableColumnBlock<T>) => spec.canChange && isTableCellChangedBlock(column, row)
  const doesOpen = (column: DataTableColumnBlock<T> | undefined) => Boolean(column && !isWhole && onOpen && !column.onCellClick?.(row) && !isEdited(column))
  // A screen reader has one button for the row: its name, or the first cell that opens it.
  const buttonAt = doesOpen(columns[nameAt]) ? nameAt : columns.findIndex(doesOpen)
  const tone = spec.rowTone?.(row)
  const note = spec.rowNote?.(row, open)
  const panel = spec.rowPanel?.(row, open)
  const isWindowed = from > pins || to < columns.length
  let covered = 0
  const cells = columns.map((column, index) => {
    if (covered > 0) { covered -= 1; return null }
    if (index >= pins && (index < from || index >= to)) {
      // One empty cell stands for all the columns off screen at that side.
      if (index === pins) return <td key="before" aria-hidden colSpan={from - pins} className="p-0" />
      return index === to ? <td key="after" aria-hidden colSpan={columns.length - to} className="p-0" /> : null
    }
    const span = Math.min(column.span?.(row) ?? 1, columns.length - index)
    covered = span - 1
    const value = drawnTableCellBlock(column, row, place)
    const blank = value === null || value === undefined || value === ''
    const onCell = column.onCellClick?.(row)
    const opens = doesOpen(column)
    const isName = index === nameAt && Boolean(onOpen) && !onCell
    const words = blank ? (column.blank === undefined ? '—' : column.blank) : (value as ReactNode)
    const isMade = !blank && Boolean(column.madeOf?.(row))
    const isPlain = typeof words === 'string' || typeof words === 'number'
    // The keyboard goes from cell to cell and opens with Enter (useTableCellsBlock); the role is for VoiceOver.
    const cell = (
      <td
        key={column.key}
        data-col={index}
        data-own-press={onCell ? '' : undefined}
        data-made-of={isMade ? '' : undefined}
        data-opens={opens ? '' : undefined}
        data-edit={isEdited(column) ? '' : undefined}
        aria-colindex={isWindowed ? index + 1 : undefined}
        colSpan={span > 1 ? span : undefined}
        title={column.cellTitle?.(row)}
        style={tablePinStyleBlock(index, pins)}
        onClick={onCell ? (event) => { event.stopPropagation(); onCell() } : opens ? event => pressTableRowBlock(event, onOpen!) : undefined}
        className={cn(
          pad,
          // A figure stays on one line: a minus over its amount reads as two things.
          column.align === 'right' && ['text-right tabular-nums', isPlain && 'whitespace-nowrap'],
          blank && 'text-muted-foreground/60',
          onCell && 'transition-colors hover:bg-muted/50',
          isName && 'ltm-table-name',
          typeof column.className === 'function' ? column.className(row) : column.className,
          index < pins && ['sticky z-[1] bg-inherit', index === pins - 1 && 'ltm-table-pin-edge'],
        )}
      >
        {index === Math.max(0, nameAt) && !spec.inText && (spec.hasMenu || !isWhole) && <HoldActionsBlock of={isPlain ? String(words) : heldRowNameBlock(row, column.key)} className="-my-1 mr-1 align-middle" />}
        {index === buttonAt && !place.onFold ? <span role="button" data-row-name="" className={isPlain ? undefined : 'contents'}>{words}</span> : isMade ? <MadeOfNumberBlock onOpen={anchor => spec.onMadeOf({ row: rowId, column: column.key }, anchor)}>{words}</MadeOfNumberBlock> : words}
      </td>
    )
    const tip = column.tip?.(row)
    return tip ? <CursorTooltipBlock key={column.key} className={TABLE_TIP_CLASS_BLOCK} content={tip}>{cell}</CursorTooltipBlock> : cell
  })
  return (
    <>
      <tr
        data-line={line}
        data-row={spec.inText ? rowId : undefined}
        title={spec.rowTitle?.(row)}
        aria-expanded={folds ? open : undefined}
        aria-selected={isPicked || undefined}
        onClick={isWhole ? onOpen : undefined}
        onKeyDown={isWhole && onOpen ? (event) => {
          if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault()
            onOpen()
          }
        } : undefined}
        onContextMenu={onMenu ? event => onMenu(line, event) : undefined}
        tabIndex={isWhole && onOpen ? 0 : undefined}
        className={cn(
          spec.isCompact ? '[clip-path:inset(0_round_6px)]' : 'border-t border-border/70',
          spec.rowAlign === 'top' ? 'align-top' : 'align-middle',
          pins > 0 && 'bg-card',
          (onOpen || !isWhole) && 'transition-colors focus-visible:outline-none',
          // A pinned cell is solid, so a pinned table's hover is a solid tint across the row.
          !isPicked && onOpen && (pins > 0 ? '[&:hover:not([data-in],:has(>:is([data-edit],[data-own-press]):hover))]:bg-muted focus-visible:bg-muted' : '[&:hover:not([data-in],:has(>:is([data-edit],[data-own-press]):hover))]:bg-muted/50 focus-visible:bg-muted/50'),
          // A picked row has its own fill, and keeps it under the pointer.
          tone && (!isPicked || tone === 'quiet') && TABLE_ROW_TONE_CLASS_BLOCK[tone],
          isPicked && SELECTED_ITEM_CLASS_BLOCK,
          isLeading && 'text-muted-foreground',
          spec.rowClassName?.(row),
        )}
      >
        {cells}
        {rowActions && (
          <td className="px-1.5 text-right" onClick={event => event.stopPropagation()}>
            {actions.length > 0 && <OverflowMenuButtonBlock entries={actions} />}
          </td>
        )}
      </tr>
      {note && (
        <tr data-continues="true" className={cn('[&:has(>td>div:empty)]:hidden', tone && TABLE_ROW_TONE_CLASS_BLOCK[tone])}>
          <td colSpan={columns.length + (rowActions ? 1 : 0)} className="p-0">
            <div className="ltm-table-note sticky left-0 w-full max-w-[var(--table-seen,100%)] select-text px-3.5 pb-2.5 text-caption text-muted-foreground">{note}</div>
          </td>
        </tr>
      )}
      {panel && (
        <tr data-continues="true">
          <td colSpan={columns.length + (rowActions ? 1 : 0)} className="select-text border-t border-border/60 p-0">
            <div className="sticky left-0 w-full max-w-[var(--table-seen,100%)]">{panel}</div>
          </td>
        </tr>
      )}
    </>
  )
}

/** One row of the shared table, drawn again only when something about it changed. */
export const DataTableRowBlock = memo(DataTableRow) as typeof DataTableRow
