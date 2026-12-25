import { useRef, type ComponentType, type ReactNode } from 'react'
import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react'
import { useEvenColumnsBlock } from '@/components/lego_blocks/hooks/units/useEvenColumnsBlock'
import { panelClassBlock, WorkspaceFactRowBlock, WorkspacePanelBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { cn } from '@/lib/utils'

export interface StatTrendBlock {
  direction: 'up' | 'down' | 'flat'
  /** "+2 this week", "−1.4 kg since Nov". */
  text: string
  /**
   * Whether this direction is good news. It sets the colour, because up is not
   * always good (weight, spending). Leave out for a neutral grey.
   */
  good?: boolean
}

/**
 * One number that matters, with its name above and, optionally, how it is
 * moving below. Use two to four in a StatRowBlock at the top of a page; more
 * than four and none of them reads as important.
 */
export function StatBlock({
  label,
  value,
  unit,
  hint,
  trend,
  icon: Icon,
  aside,
  onClick,
}: {
  label: string
  /** Already formatted: "1,240", "$82.50", "68%". */
  value: ReactNode
  /** A unit set small beside the number, so the number carries the weight: "mi", "kg", "h". */
  unit?: string
  /** A quiet line under the number, when there is no trend: "of 24 books". */
  hint?: ReactNode
  trend?: StatTrendBlock
  icon?: ComponentType<{ className?: string }>
  /** Something small on the right, such as a SparklineBlock. */
  aside?: ReactNode
  onClick?: () => void
}) {
  const TrendIcon = trend?.direction === 'up' ? ArrowUpRight : trend?.direction === 'down' ? ArrowDownRight : ArrowRight
  const trendClass = trend?.good === undefined ? 'text-muted-foreground'
    : trend.good ? 'text-success' : 'text-destructive'
  const body = (
    <>
      <div className="flex items-center gap-1.5 text-label text-muted-foreground">
        {Icon && <Icon className="h-3.5 w-3.5" />}
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-1.5 flex items-end justify-between gap-3">
        <div className="-my-[3px] truncate text-page font-semibold leading-tight tracking-tight tabular-nums text-foreground">{value}{unit && <span className="ml-1 text-body font-medium tracking-normal text-muted-foreground">{unit}</span>}</div>
        {aside && <div className="shrink-0">{aside}</div>}
      </div>
      {trend ? (
        <div className={cn('mt-2 flex items-center gap-1 text-label', trendClass)}>
          <TrendIcon className="h-3.5 w-3.5" />
          <span className="truncate">{trend.text}</span>
        </div>
      ) : hint ? <div className="mt-2 truncate text-label text-muted-foreground">{hint}</div> : null}
    </>
  )
  // A button lays its content out in a row unless told otherwise, so the column is explicit.
  const frame = cn(panelClassBlock({ press: Boolean(onClick) }), 'flex flex-col items-stretch p-4 text-left')
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={frame}>
        {body}
      </button>
    )
  }
  return <div className={frame}>{body}</div>
}

/** Lays StatBlocks out in an even row that wraps to two columns on a phone. */
export function StatRowBlock({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>
}

/**
 * One figure in a strip of them: a small name, the number with a few words
 * beside it, a line under. Quieter than a StatBlock and with no panel of its
 * own: several sit in a StatStripBlock, or in a grid beside the thing they are
 * about. `tone` colours the number only where good and bad are meant.
 */
export function StatCellBlock({ label, value, beside, sub, tone, size = 'lg', children, className }: {
  label: ReactNode
  value?: ReactNode
  /** A few words after the number: "below its high". */
  beside?: ReactNode
  sub?: ReactNode
  tone?: 'up' | 'down' | 'warn' | 'none' | null
  /** `md`: a smaller number, where more than four stand together (a SummaryPanelBlock `across` does it by itself). */
  size?: 'lg' | 'md'
  /** In place of the number, when the cell says something else (a status, a control). */
  children?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('min-w-0', className)}>
      <p className="text-label font-medium text-muted-foreground">{label}</p>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
        {children ?? (
          <span
            data-figure=""
            className={cn(
              'font-semibold leading-none tracking-tight tabular-nums text-foreground',
              size === 'lg' ? 'text-2xl' : 'text-title',
              tone === 'up' && 'text-success',
              tone === 'down' && 'text-destructive',
              tone === 'warn' && 'text-warning',
              tone === 'none' && 'text-muted-foreground/50',
            )}
          >
            {value}
          </span>
        )}
        {beside && <span className="text-body text-muted-foreground">{beside}</span>}
      </div>
      {sub && <div className="mt-1.5 text-label leading-snug text-muted-foreground">{sub}</div>}
    </div>
  )
}

/**
 * Where things stand, across the top of a page: one panel with a StatCellBlock
 * in each part, a hairline between them, stacked where it is narrow. Two to
 * four. Anything it is given is a part, so a status with a button can be one.
 */
export function StatStripBlock({ children, footer }: { children: ReactNode; /** A line under the strip, such as a failure to load. */ footer?: ReactNode }) {
  return (
    <WorkspacePanelBlock className="overflow-hidden">
      <div className="flex flex-col divide-y divide-border md:flex-row md:divide-x md:divide-y-0 [&>*]:flex-1 [&>*]:px-4 [&>*]:py-3">{children}</div>
      {footer && <div className="border-t border-border px-4 py-2 text-label">{footer}</div>}
    </WorkspacePanelBlock>
  )
}

export interface SummaryRowBlock {
  label: ReactNode
  value: ReactNode
  /** A second, quieter line under the value. */
  sub?: ReactNode
  /** Colours the value: `up` green, `down` red. Use only where up and down mean good and bad. */
  tone?: 'up' | 'down' | null
  /** Starts a new group: a hairline above it. */
  divided?: boolean
}

/** SummaryPanelBlock `across`: a cell for each figure, a hairline between them. */
function SummaryAcross({ label, value, note, rows, children, className }: { label: string; value?: ReactNode; note?: ReactNode; rows: SummaryRowBlock[]; children?: ReactNode; className?: string }) {
  const grid = useRef<HTMLDivElement>(null)
  const hasFirst = value !== undefined
  useEvenColumnsBlock(grid, rows.length + (hasFirst ? 1 : 0))
  return (
    <WorkspacePanelBlock className={cn('overflow-hidden text-body', className)}>
      {!hasFirst && <p className="px-4 pb-1 pt-3 font-semibold text-foreground">{label}</p>}
      {/* Each cell has a line at its left and its top; the outer ones lie under the panel's edge. */}
      <div ref={grid} className={cn('-ml-px grid [&>*]:border-l [&>*]:border-t [&>*]:border-border [&>*]:px-4 [&>*]:py-3 [&[data-first-wide]>:first-child]:col-span-2 [&:not([data-stacked])_[data-figure]]:whitespace-nowrap', hasFirst && '-mt-px')}>
        {hasFirst && <StatCellBlock label={label} value={value} />}
        {rows.map((row, index) => <StatCellBlock key={index} size="md" label={row.label} value={row.value} sub={row.sub} tone={row.tone} />)}
      </div>
      {note && <p className="border-t border-border px-4 py-2 text-label text-muted-foreground">{note}</p>}
      {children && <div className="border-t border-border px-4 py-2">{children}</div>}
    </WorkspacePanelBlock>
  )
}

/**
 * A page's answer in a few numbers: a small label, optionally one large
 * figure with a line under it, then rows of label and value. It is what goes
 * in a TabPageBlock's `aside` ("Studied · 23 businesses · This year 23 · …"),
 * and, without the large figure, the facts about one thing on its own page.
 * A row whose value is empty is left out, so the panel never has holes.
 * Above a table of the full width: `across`.
 */
export function SummaryPanelBlock({
  label,
  value,
  note,
  rows = [],
  across = false,
  children,
  className,
}: {
  label: string
  /** The headline figure, already formatted: "23 businesses". */
  value?: ReactNode
  /** One quiet line under the figure: "Latest: Dune, Dec 8". */
  note?: ReactNode
  rows?: SummaryRowBlock[]
  /**
   * The same figures side by side, above a table that needs the page's whole width: `value` first and a little
   * larger, up to seven on a line, more in even lines, `note` and `children` at the foot. `divided` says nothing here.
   */
  across?: boolean
  /** Anything else that belongs in the panel, under the rows. */
  children?: ReactNode
  className?: string
}) {
  const filled = rows.filter(row => row.value !== null && row.value !== undefined && row.value !== '' && row.value !== false)
  if (across) return <SummaryAcross label={label} value={value} note={note} rows={filled} className={className}>{children}</SummaryAcross>
  return (
    <WorkspacePanelBlock className={cn('px-4 pb-2 pt-3.5 text-body', className)}>
      <p className="font-semibold text-foreground">{label}</p>
      {value !== undefined && <p className="mt-2 text-heading font-bold leading-tight tracking-tight tabular-nums">{value}</p>}
      {note && <p className="mt-0.5 text-caption text-muted-foreground">{note}</p>}
      <div className={cn('divide-y divide-border/80', (value !== undefined || note) ? 'mt-2' : 'mt-1')}>
        {filled.map((row, index) => (
          <WorkspaceFactRowBlock key={index} label={row.label} value={row.value} sub={row.sub} tone={row.tone} divided={row.divided} />
        ))}
      </div>
      {children}
    </WorkspacePanelBlock>
  )
}
