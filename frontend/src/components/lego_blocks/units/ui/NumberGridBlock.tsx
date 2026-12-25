import { PRESS_BY_KEYS_BLOCK } from '@/services/lego_blocks/units/keyPressBlock'
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useSameListBlock } from '@/components/lego_blocks/hooks/units/useSameListBlock'
import CursorTooltipBlock from '@/components/lego_blocks/units/CursorTooltipBlock'
import { headerSpansBlock, startsColumnBlock } from '@/services/lego_blocks/units/dataTableRowsBlock'
import { NumberGridPictureRowBlock, type NumberGridPictureBlock } from '@/components/lego_blocks/units/ui/NumberGridPictureBlock'
import { NumberGridTurnedBlock, type NumberGridChartBlock } from '@/components/lego_blocks/units/ui/NumberGridChartBlock'
import { numberGridPlacesBlock, numberGridSectionsBlock } from '@/services/lego_blocks/units/numberGridChartBlock'
import { cn } from '@/lib/utils'

/** A heading over others, when it is more than words (struck through, with a badge). */
export interface NumberGridOverBlock { key: string; label: ReactNode }

export interface NumberGridColumnBlock {
  key: string
  label: ReactNode
  /** The heading in plain words, for `chart`: "VL 2026". A column without one is not drawn. */
  name?: string
  /** It is not a whole one: "3 months". A chart keeps it apart from the whole ones. */
  part?: string
  /** The key of the column it is compared with; the one before it when left out. For quarters, the same one a year ago. */
  before?: string
  /** Hover text on the heading. */
  title?: string
  /** Headings over this one, outermost first; neighbours with the same one share it ("Model A" over its three columns). */
  over?: Array<string | NumberGridOverBlock>
  /** The column being looked at (this year, the day picked): its heading and cells are tinted. */
  active?: boolean
  align?: 'left' | 'right' | 'center'
  headerClassName?: string
  /** Extra classes for every cell under it. */
  className?: string
  /** Clicking the heading or any cell under it picks the column. */
  onPick?: () => void
}

export interface NumberGridCellBlock {
  value: ReactNode
  /** The amount itself, for `chart`, when `value` is more than a number. */
  amount?: number
  title?: string
  /** A hover card, when the figure is made of others. */
  tip?: ReactNode
  className?: string
  /** A cell's own tint, for `look="tiles"`: worked out from its amount. */
  style?: CSSProperties
  onClick?: () => void
}

export interface NumberGridRowBlock {
  key: string
  label: ReactNode
  /** The label in plain words, for `chart`, when it is more than words. */
  name?: string
  /** On a heading: the rows after it add up to one whole, so they may be piled up. */
  isParts?: boolean
  title?: string
  /**
   * `heading`: names the rows after it and has no cells. `under`: says more
   * about the row above it (what was expected of it), set in, with no line between.
   */
  kind?: 'row' | 'heading' | 'under'
  /** One per column, in order. `null` for nothing there. */
  cells?: Array<NumberGridCellBlock | string | number | null>
  /** The row that carries the grid: a little heavier. */
  strong?: boolean
  className?: string
  labelClassName?: string
}

/** Opens the scrolled grid with one row in its middle, or at its last columns with one still whole. */
function useOpeningPlaceBlock(rows: NumberGridRowBlock[], columns: NumberGridColumnBlock[], { centerRow, maxHeight, newestColumn }: { centerRow?: string; maxHeight?: number; newestColumn?: string }) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const centerRef = useRef<HTMLTableRowElement>(null)
  const rowKeys = useSameListBlock(rows.map(row => row.key))
  useLayoutEffect(() => {
    const box = scrollRef.current
    const row = centerRef.current
    if (!maxHeight || !centerRow || !box || !row) return
    // Measured on screen: a table row's offsetTop is from its table, not from this box.
    box.scrollTop += row.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 2 + row.offsetHeight / 2
  }, [maxHeight, centerRow, rowKeys])
  const columnKeys = useSameListBlock(columns.map(column => column.key))
  useLayoutEffect(() => {
    const box = scrollRef.current
    const heads = box?.querySelectorAll<HTMLElement>('thead tr:last-child > th')
    const head = heads?.[columnKeys.indexOf(newestColumn ?? '') + 1]
    if (!newestColumn || !box || !heads || !head || head === heads[0]) return
    // To the right until the column meets the labels, which cover the box's left part when pinned; the browser stops at the end.
    // One wider than the room there is shows its right side, where the figures are.
    const [at, room] = [head.getBoundingClientRect(), box.getBoundingClientRect()]
    box.scrollLeft += Math.max(at.left - room.left - heads[0].offsetWidth, at.right - room.right)
  }, [newestColumn, columnKeys])
  return { scrollRef, centerRef }
}

const overLabel = (over: string | NumberGridOverBlock | undefined): ReactNode => (typeof over === 'object' ? over.label : over)

const ALIGN = { left: 'text-left', right: 'text-right', center: 'text-center' } as const

interface GridProps {
  columns: NumberGridColumnBlock[]
  rows: NumberGridRowBlock[]
  /** The words over the row labels. */
  corner?: ReactNode
  /** `plain`: no lines, for a few rows in a hover card. */
  look?: 'lines' | 'tiles' | 'plain'
  /** `sm` inside a hover card, a board card or a narrow column. */
  size?: 'sm' | 'md'
  /** `quiet`: small grey headings, where the row labels matter more. */
  headings?: 'strong' | 'quiet'
  /** `content`: only as wide as its figures. */
  fit?: 'full' | 'content'
  /** Pixels below which it scrolls sideways instead of squeezing. */
  minWidth?: number
  /** The row labels stay put while the figures scroll sideways under them. */
  pinLabels?: boolean
  /** Wider than its place, it opens at its last columns, but never past this one (its key): the year it is now. */
  newestColumn?: string
  /** Scrolls down inside this height, the headings staying in view. */
  maxHeight?: number
  /** With `maxHeight`: opens scrolled so this row (its key) is in the middle. */
  centerRow?: string
  /** A quiet line under the grid. */
  footer?: ReactNode
  /** Bars over the headings, each column's over its own figures. */
  picture?: NumberGridPictureBlock
  className?: string
}

/**
 * A small grid of figures read by its two headings: measures down and years
 * across, prices down and dates across, settings against settings. Nothing in
 * it sorts and no row opens; that is a DataTableBlock. It has no panel of its
 * own: put it in yours.
 *
 * `look="tiles"` gives each cell its own small tile to tint by its amount, for
 * seeing at once where a grid turns from loss to gain.
 */
export function NumberGridBlock({ chart, ...grid }: GridProps & {
  /** The grid can turn into a chart: lines, a comparison, many small ones, a pile. One section (a `heading` and its rows) at a time. */
  chart?: NumberGridChartBlock
}) {
  const { columns, rows, corner } = grid
  if (!chart) return <Grid {...grid} />
  const isNewestFirst = chart.isNewestFirst === true
  return (
    <NumberGridTurnedBlock chart={chart} places={numberGridPlacesBlock(columns, isNewestFirst)} sections={numberGridSectionsBlock(columns, rows, isNewestFirst, typeof corner === 'string' ? corner : undefined)}>
      <Grid {...grid} />
    </NumberGridTurnedBlock>
  )
}

function Grid({
  columns,
  rows,
  corner,
  look = 'lines',
  size = 'md',
  headings = 'strong',
  fit = 'full',
  minWidth,
  pinLabels = false,
  newestColumn,
  maxHeight,
  centerRow,
  footer,
  picture,
  className,
}: GridProps) {
  const [scrolled, setScrolled] = useState(false)
  const { scrollRef, centerRef } = useOpeningPlaceBlock(rows, columns, { centerRow, maxHeight, newestColumn })

  const tiles = look === 'tiles'
  const sticks = Boolean(maxHeight)
  const pad = size === 'sm' ? 'px-2 py-1' : 'px-2.5 py-1.5'
  const paths = columns.map(column => (column.over ?? []).map(over => (typeof over === 'string' ? over : over.key)))
  const levels = Math.max(0, ...paths.map(path => path.length))
  const hasHead = levels > 0 || Boolean(corner) || columns.some(column => column.label !== null && column.label !== undefined && column.label !== '')
  // A line where one outer heading ends and the next begins.
  const rule = (at: number) => levels > 0 && startsColumnBlock(paths, at) && 'border-l border-border'
  // The first column sits against the panel's own padding.
  const labelCell = cn(pad, 'text-left', pinLabels && ['sticky left-0 z-[1] bg-card transition-shadow', scrolled && 'shadow-edge'])
  const headCell = cn(pad, 'align-bottom leading-tight', headings === 'strong' ? 'text-label font-semibold' : 'text-caption font-normal text-muted-foreground')
  const line = look !== 'lines' ? '' : 'border-t border-border/60'

  const drawCell = (row: NumberGridRowBlock, column: NumberGridColumnBlock, at: number) => {
    const given = row.cells?.[at]
    const cell: NumberGridCellBlock = given !== null && typeof given === 'object' ? given : { value: given }
    const empty = cell.value === null || cell.value === undefined || cell.value === ''
    const onClick = cell.onClick ?? column.onPick
    const drawn = (
      <td
        key={column.key}
        title={cell.title}
        style={cell.style}
        onClick={onClick}
        className={cn(
          pad,
          'align-top',
          ALIGN[column.align ?? 'right'],
          tiles ? 'rounded' : rule(at),
          row.kind === 'under' && 'pt-0 text-label italic text-muted-foreground',
          row.strong && 'font-medium',
          column.active && !tiles && 'bg-info-vivid/5',
          onClick && '',
          column.className,
          cell.className,
        )}
      >
        {empty ? (tiles ? null : <span className="text-muted-foreground/50">–</span>) : cell.onClick ? <span {...PRESS_BY_KEYS_BLOCK}>{cell.value}</span> : cell.value}
      </td>
    )
    return cell.tip ? <CursorTooltipBlock key={column.key} instant className="max-w-none border-border bg-card/95 text-foreground dark:border-border" content={cell.tip}>{drawn}</CursorTooltipBlock> : drawn
  }

  return (
    <div className={className}>
      <div
        ref={scrollRef}
        onScroll={pinLabels ? (event) => {
          const next = event.currentTarget.scrollLeft > 0
          if (next !== scrolled) setScrolled(next)
        } : undefined}
        style={maxHeight ? { maxHeight } : undefined}
        className={sticks ? 'overflow-auto' : 'overflow-x-auto'}
      >
        <table
          style={minWidth ? { minWidth } : undefined}
          className={cn('tabular-nums', tiles ? 'border-separate border-spacing-[2px]' : 'border-collapse', fit === 'full' && 'w-full', size === 'sm' ? 'text-label' : 'text-body')}
        >
          {hasHead && (
            <thead className={cn(sticks && 'sticky top-0 z-[2] bg-card')}>
              {picture && <NumberGridPictureRowBlock picture={picture} columnKeys={columns.map(column => column.key)} labelClassName={labelCell} />}
              {Array.from({ length: levels }, (_, level) => (
                <tr key={level}>
                  <td className={cn(labelCell, sticks && 'bg-card')} />
                  {headerSpansBlock(paths, level).map(cell => (
                    <th key={cell.at} scope={cell.span > 1 ? 'colgroup' : 'col'} colSpan={cell.span} className={cn(headCell, cell.span > 1 ? 'border-b border-border text-center' : ALIGN[columns[cell.at].align ?? 'right'], cell.startsBlock && 'border-l border-border')}>
                      <span className="inline-block first-letter:uppercase">{overLabel(columns[cell.at].over?.[level])}</span>
                    </th>
                  ))}
                </tr>
              ))}
              <tr>
                <th scope="col" className={cn(labelCell, 'align-bottom text-caption font-normal text-muted-foreground')}>{corner}</th>
                {columns.map((column, at) => (
                  <th
                    key={column.key}
                    scope="col"
                    title={column.title}
                    onClick={column.onPick}
                    className={cn(headCell, ALIGN[column.align ?? 'right'], rule(at), column.active && 'text-info', column.onPick && 'hover:text-info', column.headerClassName)}
                  >
                    {column.onPick ? <span {...PRESS_BY_KEYS_BLOCK} aria-pressed={Boolean(column.active)}>{column.label}</span> : column.label}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {rows.map((row, index) => {
              if (row.kind === 'heading') {
                return (
                  <tr key={row.key} className={row.className}>
                    {/* Its own cell, then one across the rest, so a pinned label stays a label's width; its words run on over the rest. */}
                    <th scope="rowgroup" title={row.title} colSpan={pinLabels ? undefined : columns.length + 1} className={cn(labelCell, 'whitespace-nowrap pb-1 text-caption font-semibold text-muted-foreground', pinLabels && 'max-w-0', index > 0 ? 'pt-3' : 'pt-1', row.labelClassName)}>{row.label}</th>
                    {pinLabels && <td colSpan={columns.length} />}
                  </tr>
                )
              }
              const under = row.kind === 'under'
              return (
                <tr key={row.key} ref={row.key === centerRow ? centerRef : undefined} className={cn(!under && (index > 0 || hasHead) && line, row.strong && 'text-foreground', row.className)}>
                  <th
                    scope="row"
                    title={row.title}
                    className={cn(labelCell, 'align-top font-normal text-muted-foreground', under && 'pl-6 pt-0 text-caption italic', row.strong && 'font-medium text-foreground/90', row.labelClassName)}
                  >
                    {row.label}
                  </th>
                  {columns.map((column, at) => drawCell(row, column, at))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {footer && <p className="mt-2 text-caption text-muted-foreground">{footer}</p>}
    </div>
  )
}
