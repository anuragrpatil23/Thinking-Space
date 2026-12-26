import { useEffect, useRef, type ReactNode } from 'react'
import { useEvenColumnsBlock } from '@/components/lego_blocks/hooks/units/useEvenColumnsBlock'
import { SparklineBlock } from '@/components/lego_blocks/units/ui/ChartBlock'
import { StatCellBlock } from '@/components/lego_blocks/units/ui/StatCellBlock'
import { TONE_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/toneClassBlock'
import { WorkspacePanelBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { cn } from '@/lib/utils'
import type { MadeOfBlock } from '@/services/lego_blocks/units/madeOfBlock'
import { hasLineBlock, whyNoLinesBlock, whyNoWholeBlock } from '@/services/lego_blocks/units/summaryLookBlock'
import { formatTabNumberBlock, formatTabPercentBlock } from '@/services/lego_blocks/units/tabFormatBlock'

export type SummaryLookBlock = 'plain' | 'lines' | 'parts'

/** What a figure `across` can have besides its words. */
export interface SummaryAcrossFigureBlock {
  /** For the look `lines`: what it was, oldest first, in its own unit. Left out: no line, and its room stays. */
  history?: Array<number | null>
  /** For the look `parts`: how much of the whole it is, as a number. On the panel itself: the large figure is a part too, what is left. */
  amount?: number
}

export interface SummaryRowBlock extends SummaryAcrossFigureBlock {
  label: ReactNode
  value: ReactNode
  /** A second, quieter line under the value. */
  sub?: ReactNode
  /** Colours the value: `up` green, `down` red. Use only where up and down mean good and bad. */
  tone?: 'up' | 'down' | null
  /** What the figure is made of: it has a dotted line, and a click opens its rows in a card. */
  madeOf?: () => MadeOfBlock
  /** Starts a new group: a hairline above it. */
  divided?: boolean
}

interface AcrossProps extends SummaryAcrossFigureBlock {
  label: string
  value?: ReactNode
  note?: ReactNode
  rows: SummaryRowBlock[]
  look: SummaryLookBlock
  whole?: { amount: number; words: string }
  children?: ReactNode
  className?: string
}

/** The large figure's colour, then one for each row; as many as there may be parts. */
const OWN = TONE_CLASS_BLOCK.teal
const ROWS = (['blue', 'orange', 'lime', 'violet', 'rose', 'cyan', 'brown', 'indigo', 'fuchsia', 'slate'] as const).map(tone => TONE_CLASS_BLOCK[tone])

/** The same room with a line or without one, so that the words under it stand on one height. */
function LineUnder({ history, color, sub }: { history?: Array<number | null>; color: string; sub?: ReactNode }) {
  const known = hasLineBlock(history) ? history.filter((value): value is number => value !== null) : null
  const say = (value: number) => formatTabNumberBlock(value)
  return (
    <>
      <span className="block h-[30px]">
        {known && <SparklineBlock values={history!} width={120} height={30} className={cn('max-w-full', color)} />}
        {known && <span className="sr-only">{`From ${say(known[0])} to ${say(known[known.length - 1])}, lowest ${say(Math.min(...known))}, highest ${say(Math.max(...known))}. `}</span>}
      </span>
      {sub && <span className="mt-1.5 block">{sub}</span>}
    </>
  )
}

function Named({ dot, share, children }: { dot: string; share: number; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden="true" className={cn('h-2.5 w-2.5 shrink-0 rounded-full', dot)} />
      <span className="min-w-0">{children}<span className="sr-only">, {share > 0 && share < 0.01 ? 'less than 1%' : formatTabPercentBlock(share)} of the whole</span></span>
    </span>
  )
}

/** The look `parts`, from the panel's top to the foot of its figures. */
function Parts({ label, value, amount, whole, rows }: Pick<AcrossProps, 'label' | 'value' | 'amount' | 'rows'> & { whole: { amount: number; words: string } }) {
  const grid = useRef<HTMLDivElement>(null)
  useEvenColumnsBlock(grid, rows.length)
  const bar = [...rows.map((row, at) => ({ amount: row.amount!, dot: ROWS[at].dot })), { amount: amount ?? 0, dot: OWN.dot }]
  return (
    <div className="pb-1 pt-3">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1 px-4">
        {value === undefined ? <p className="font-semibold text-foreground">{label}</p>
          : <StatCellBlock label={amount === undefined ? label : <Named dot={OWN.dot} share={amount / whole.amount}>{label}</Named>} value={value} />}
        <p className="tabular-nums text-muted-foreground">{whole.words}</p>
      </div>
      <div aria-hidden="true" data-parts="" className="mx-4 mt-3 flex h-5 gap-0.5 overflow-hidden rounded-md">
        {bar.map((part, at) => part.amount > 0 && <span key={at} className={part.dot} style={{ flexGrow: part.amount, flexBasis: 0, minWidth: 4 }} />)}
      </div>
      <div ref={grid} className="mt-1 grid [&>*]:px-4 [&>*]:py-2.5 [&[data-first-wide]>:first-child]:col-span-2 [&:not([data-stacked])_[data-figure]]:whitespace-nowrap">
        {rows.map((row, at) => <StatCellBlock key={at} size="md" label={<Named dot={ROWS[at].dot} share={row.amount! / whole.amount}>{row.label}</Named>} value={row.value} sub={row.sub} tone={row.tone} />)}
      </div>
    </div>
  )
}

/** A cell for each figure: with a hairline between them, or with its line. */
function Cells({ label, value, history, rows, hasLines }: Pick<AcrossProps, 'label' | 'value' | 'history' | 'rows'> & { hasLines: boolean }) {
  const grid = useRef<HTMLDivElement>(null)
  const hasFirst = value !== undefined
  useEvenColumnsBlock(grid, rows.length + (hasFirst ? 1 : 0))
  // The large figure and the others stand on one line, and so do the lines under them
  const cell = hasLines ? '[&>div:first-of-type]:min-h-6 [&>div:first-of-type]:items-end' : undefined
  return (
    <>
      {!hasFirst && <p className="px-4 pb-1 pt-3 font-semibold text-foreground">{label}</p>}
      {/* Each cell has a line at its left and its top; the outer ones lie under the panel's edge. */}
      <div ref={grid} className={cn('grid [&>*]:px-4 [&>*]:py-3 [&[data-first-wide]>:first-child]:col-span-2 [&:not([data-stacked])_[data-figure]]:whitespace-nowrap', !hasLines && '-ml-px [&>*]:border-l [&>*]:border-t [&>*]:border-border', !hasLines && hasFirst && '-mt-px')}>
        {hasFirst && <StatCellBlock className={cell} label={label} value={value} sub={hasLines ? <LineUnder history={history} color={OWN.text} /> : undefined} />}
        {rows.map((row, at) => (
          <StatCellBlock key={at} className={cell} size="md" label={row.label} value={row.value} tone={row.tone}
            sub={hasLines ? <LineUnder history={row.history} color={ROWS[at % ROWS.length].text} sub={row.sub} /> : row.sub} />
        ))}
      </div>
    </>
  )
}

/** SummaryPanelBlock `across`, in one of its looks; the plain one where another would not be true. */
export default function SummaryAcrossBlock({ label, value, note, rows, look, history, amount, whole, children, className }: AcrossProps) {
  const whyNot = look === 'lines' ? whyNoLinesBlock([value === undefined ? undefined : history, ...rows.map(row => row.history)])
    : look === 'parts' ? whyNoWholeBlock({ parts: rows.map(row => row.amount), own: value === undefined ? undefined : amount, whole: whole?.amount })
      : null
  useEffect(() => {
    if (whyNot && import.meta.env.DEV) console.warn(`[kit] SummaryPanelBlock "${label}" is drawn plain, not as "${look}": ${whyNot}.`)
  }, [whyNot, label, look])
  return (
    <WorkspacePanelBlock className={cn('overflow-hidden text-body', className)}>
      {look === 'parts' && whole && !whyNot ? <Parts {...{ label, value, amount, whole, rows }} />
        : <Cells {...{ label, value, history, rows }} hasLines={look === 'lines' && !whyNot} />}
      {note && <p className="border-t border-border px-4 py-2 text-label text-muted-foreground">{note}</p>}
      {children && <div className="border-t border-border px-4 py-2">{children}</div>}
    </WorkspacePanelBlock>
  )
}
