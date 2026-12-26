import type { KeyboardEvent, MouseEvent } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import CursorTooltipBlock from '@/components/lego_blocks/units/CursorTooltipBlock'
import { TABLE_TIP_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/DataTableRowBlock'
import type { DataTableColumnBlock, DataTableGroupBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import { MADE_OF_LINE_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/MadeOfCardBlock'
import type { MadeOfBlock } from '@/services/lego_blocks/units/madeOfBlock'
import { cn } from '@/lib/utils'

const GROUP_DOT_CLASS: Record<NonNullable<DataTableGroupBlock['dot']>, string> = {
  emerald: 'bg-success-solid',
  amber: 'bg-warning-solid',
  sky: 'bg-info-solid',
  red: 'bg-destructive',
  zinc: 'bg-muted-foreground/60',
}

/** A group's own line in the shared table: its name, its count, its totals under their columns. */
export function DataTableGroupRowBlock<T>({ group, open, count, columns, hasActions, isBand, padX, isCard = false, onToggle, madeOf, onMadeOf }: {
  group: DataTableGroupBlock
  open: boolean
  count: number
  columns: Array<DataTableColumnBlock<T>>
  hasActions: boolean
  isBand: boolean
  /** The rows' own room at the sides, so that a total ends where the figures under it end. */
  padX: string
  /** Over a phone's cards, which have no columns: the totals stand in a line under the name. */
  isCard?: boolean
  /** What a total of this group is made of, for a column that says it. */
  madeOf?: (column: DataTableColumnBlock<T>) => (() => MadeOfBlock) | null
  onMadeOf?: (of: MadeOfBlock, anchor: Element) => void
  /** Given when the group folds. */
  onToggle?: () => void
}) {
  const totalAt = group.totals ? columns.findIndex(column => group.totals![column.key] !== undefined && group.totals![column.key] !== null) : -1
  const labelSpan = isCard ? 1 : totalAt > 0 ? totalAt : columns.length + (hasActions ? 1 : 0)
  /** A total as it is drawn, with the dotted line and the press of one that opens. */
  const total = (column: DataTableColumnBlock<T>) => {
    const make = madeOf?.(column)
    return make
      ? { words: <span className={MADE_OF_LINE_CLASS_BLOCK}>{group.totals![column.key]}</span>, press: { 'data-made-of': '', onContextMenu: (event: MouseEvent) => { event.preventDefault(); onMadeOf?.(make(), event.currentTarget) } } }
      : { words: group.totals![column.key], press: undefined }
  }
  const Chevron = open ? ChevronDown : ChevronRight
  const words = isBand ? group.label : (
    <>
      {onToggle && <Chevron aria-hidden className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
      {group.dot && <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', GROUP_DOT_CLASS[group.dot])} />}
      <span className={cn(onToggle && 'font-semibold')}>{group.label}</span>
      {group.count !== null && <span className="font-normal tabular-nums text-muted-foreground">{group.count ?? count}</span>}
      {group.note && <span className="font-normal text-muted-foreground">{group.note}</span>}
    </>
  )
  return (
    <tr
      {...(onToggle ? {
        onClick: onToggle,
        onKeyDown: (event: KeyboardEvent) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onToggle() } },
        tabIndex: 0,
        'aria-expanded': open,
      } : {})}
      className={cn(onToggle && 'border-t border-border/70 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring')}
    >
      <td
        colSpan={labelSpan}
        className={cn(isBand ? 'border-t border-border/70 bg-muted/70 py-1.5 text-caption font-medium text-muted-foreground'
          : onToggle ? 'py-2 text-label font-medium text-foreground' : 'pb-1 pt-4 text-label font-medium text-foreground')}
      >
        {/* The label stays at the left edge while the table scrolls sideways. */}
        <span className={cn('sticky left-0 px-3.5', isBand ? 'inline-block' : 'ltm-table-group inline-flex items-center gap-2')}>{words}</span>
        {isCard && totalAt >= 0 && (
          <span className="ltm-table-group flex flex-wrap gap-x-3 px-3.5 text-caption font-normal text-muted-foreground">
            {columns.slice(totalAt).flatMap(column => (group.totals![column.key] ? [<span key={column.key}>{column.header} <span className="tabular-nums text-foreground" {...total(column).press}>{total(column).words}</span></span>] : []))}
          </span>
        )}
      </td>
      {!isCard && totalAt > 0 && columns.slice(totalAt).map((column) => {
        const { words, press } = total(column)
        const cell = (
          <td key={column.key} {...press} className={cn('whitespace-nowrap py-1.5', isBand ? 'text-caption text-muted-foreground' : 'text-label font-medium text-foreground', padX, column.align === 'right' && 'text-right tabular-nums', isBand && 'border-t border-border/70 bg-muted/70')}>
            {words}
          </td>
        )
        const tip = group.totalTips?.[column.key]
        return tip ? <CursorTooltipBlock key={column.key} className={TABLE_TIP_CLASS_BLOCK} content={tip}>{cell}</CursorTooltipBlock> : cell
      })}
      {!isCard && totalAt > 0 && hasActions && <td />}
    </tr>
  )
}
