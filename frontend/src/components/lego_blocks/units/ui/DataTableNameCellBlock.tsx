import type { ReactNode } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { FOCUS_RING_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'
import type { DataTableRowPlaceBlock } from '@/components/lego_blocks/units/ui/dataTableTypesBlock'
import { cn } from '@/lib/utils'

/**
 * A cell with a second, quieter line under its value: a price and the day it
 * is from, a range and its middle. `tone` colours the first line.
 */
export function TableCellBlock({ primary, secondary, tone }: { primary: ReactNode; secondary?: ReactNode; tone?: 'up' | 'down' | 'warn' | null }) {
  return (
    <span className="block">
      <span className={cn('block', tone === 'up' && 'text-success', tone === 'down' && 'text-destructive', tone === 'warn' && 'text-warning')}>{primary}</span>
      {secondary && secondary !== primary && <span className="block text-caption text-muted-foreground">{secondary}</span>}
    </span>
  )
}

/** How far each step down is set in, in pixels. */
const STEP = 28

/**
 * Sets anything in by its place among rows under rows, joined to the row above
 * by a line, with a small arrow when it folds. A row's name goes in a
 * TableNameCellBlock, which does this too.
 */
export function TableTreeCellBlock({ place, indent = place.depth * STEP, children }: {
  place: DataTableRowPlaceBlock
  /** Pixels from the left, when a deeper row should line up with something other than its depth. */
  indent?: number
  children: ReactNode
}) {
  if (place.depth === 0 && !place.folds) return <>{children}</>
  const Chevron = place.open ? ChevronDown : ChevronRight
  const { onFold } = place
  return (
    <div className="flex items-start gap-2" style={indent > 0 ? { paddingLeft: indent } : undefined}>
      {place.depth > 0 && <span aria-hidden className="-ml-4 -mt-2 h-6 w-3 shrink-0 rounded-bl border-b-2 border-l-2 border-border" />}
      {place.folds && (onFold ? (
        <button
          type="button"
          aria-label={place.open ? 'Fold' : 'Unfold'}
          aria-expanded={place.open}
          onClick={(event) => { event.stopPropagation(); onFold() }}
          className={cn('ltm-touch-reach -ml-1 flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground', FOCUS_RING_CLASS_BLOCK)}
        >
          <Chevron aria-hidden className="h-3.5 w-3.5" />
        </button>
      ) : <Chevron aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />)}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

/**
 * The cell that names a row: a mark or a picture, the name, and a quiet line
 * over it (what it is: "Sub-goal 2", a ticker) or under it (its code, its
 * kind). In a table with rows under rows, pass the `place` the column's `cell`
 * is given: it is then set in, joined to its parent, and folds.
 */
export function TableNameCellBlock({ name, over, under, mark, place, indent, strong = false, title }: {
  name: ReactNode
  over?: ReactNode
  under?: ReactNode
  /** A logo, an icon or a dot, about 24 px. Give every row one, or none, so that the names stay in line. */
  mark?: ReactNode
  place?: DataTableRowPlaceBlock
  indent?: number
  /** A parent among its parts, the one thing the row is about. */
  strong?: boolean
  /** Hover text for the name. */
  title?: string
}) {
  const words = (
    <div className="min-w-0">
      {over && <div className="text-label text-muted-foreground">{over}</div>}
      <div title={title} className={cn('break-words text-foreground first-letter:uppercase', strong && 'font-semibold')}>{name}</div>
      {under && <div className="text-caption font-normal text-muted-foreground">{under}</div>}
    </div>
  )
  const cell = mark ? <div className={cn('flex gap-3', over || under ? 'items-center' : 'items-start')}><span className="flex shrink-0 items-center">{mark}</span>{words}</div> : words
  return place ? <TableTreeCellBlock place={place} indent={indent}>{cell}</TableTreeCellBlock> : cell
}
