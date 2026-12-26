import type { ComponentType, ReactNode } from 'react'
import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react'
import SummaryAcrossBlock, { type SummaryAcrossFigureBlock, type SummaryLookBlock, type SummaryRowBlock } from '@/components/lego_blocks/units/ui/SummaryAcrossBlock'
import { panelClassBlock, WorkspaceFactRowBlock, WorkspacePanelBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { MadeOfFigureBlock } from '@/components/lego_blocks/units/ui/MadeOfCardBlock'
import type { MadeOfBlock, MadeOfPlaceBlock } from '@/services/lego_blocks/units/madeOfBlock'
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
  value: figure,
  madeOf,
  madeOfIn,
  note,
  rows = [],
  across = false,
  look = 'plain',
  history,
  amount,
  whole,
  children,
  className,
}: SummaryAcrossFigureBlock & {
  label: string
  /** The headline figure, already formatted: "23 businesses". */
  value?: ReactNode
  /** What the headline figure is made of, as on a row. */
  madeOf?: () => MadeOfBlock
  /** Where that opens first, the rows' too: `card` (left out), or at once in the `panel` over the page. */
  madeOfIn?: MadeOfPlaceBlock
  /** One quiet line under the figure: "Latest: Dune, Dec 8". */
  note?: ReactNode
  rows?: SummaryRowBlock[]
  /**
   * The same figures side by side, above a table that needs the page's whole width: `value` first and a little
   * larger, up to seven on a line, more in even lines, `note` and `children` at the foot. `divided` says nothing here.
   */
  across?: boolean
  /**
   * How the figures `across` look. `plain`; `lines`, a small line of its `history` under each; `parts`, one bar of
   * parts that together are the `whole`. A look that would not be true of the figures is drawn plain, and in
   * development the console says why.
   */
  look?: SummaryLookBlock
  /** With `parts`: what they add up to, and how that is said beside the large figure ("of $48,200.00 that came in"). */
  whole?: { amount: number; words: string }
  /** Anything else that belongs in the panel, under the rows. */
  children?: ReactNode
  className?: string
}) {
  const opened = (words: ReactNode, make?: () => MadeOfBlock) => (make && words !== undefined ? <MadeOfFigureBlock madeOf={make} opensIn={madeOfIn}>{words}</MadeOfFigureBlock> : words)
  const filled = rows.filter(row => row.value !== null && row.value !== undefined && row.value !== '' && row.value !== false).map(row => ({ ...row, value: opened(row.value, row.madeOf) }))
  const value = opened(figure, madeOf)
  if (across) return <SummaryAcrossBlock {...{ label, value, note, look, history, amount, whole, className }} rows={filled}>{children}</SummaryAcrossBlock>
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
