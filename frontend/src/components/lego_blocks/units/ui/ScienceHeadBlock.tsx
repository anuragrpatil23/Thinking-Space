import type { ReactNode } from 'react'
import { ChartNoAxesColumn, Rows3 } from 'lucide-react'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { cn } from '@/lib/utils'

export const SCIENCE_ROUND_CLASS_BLOCK = 'rounded-full border-2 border-transparent bg-clip-padding aria-pressed:bg-foreground/[0.06] aria-pressed:text-foreground'

/** The two that turn a chart into rows and back, in the order they have over the shared table. */
export function SciencePictureOrRowsBlock({ isRows, rows, onTurn }: { isRows: boolean; rows: string; onTurn: (isRows: boolean) => void }) {
  return (
    <>
      <IconButtonBlock icon={Rows3} label={rows} aria-pressed={isRows} onClick={() => onTurn(true)} className={SCIENCE_ROUND_CLASS_BLOCK} />
      <IconButtonBlock icon={ChartNoAxesColumn} label="Chart" aria-pressed={!isRows} onClick={() => onTurn(false)} className={SCIENCE_ROUND_CLASS_BLOCK} />
    </>
  )
}

/** The type of every scientific chart's title and of the quiet line under it. */
export const SCIENCE_TITLE_CLASS_BLOCK = 'text-lead font-semibold tracking-tight text-foreground'
export const SCIENCE_SUBTITLE_CLASS_BLOCK = 'text-body text-muted-foreground'

/**
 * The head of a chart on a page's own card, where there are no tabs on its
 * edge: the title in the middle with its quiet line under it, then one row
 * close over the chart, the choices at the left and chart or table at the right.
 */
export function ScienceHeadBlock({ title, subtitle, choices, turn, className }: {
  title: string
  subtitle?: ReactNode
  choices?: ReactNode
  turn?: { isTable: boolean; onTurn: (isTable: boolean) => void }
  className?: string
}) {
  return (
    <div className={cn('min-w-0', className)}>
      <h3 className={cn(SCIENCE_TITLE_CLASS_BLOCK, 'text-balance text-center')}>{title}</h3>
      {subtitle && <p className={cn(SCIENCE_SUBTITLE_CLASS_BLOCK, 'text-balance text-center')}>{subtitle}</p>}
      {(choices || turn) && (
        <div data-not-text="" className="mt-4 flex items-center gap-x-3">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">{choices}</div>
          {turn && <div className="ml-auto flex shrink-0 items-center gap-0.5 text-muted-foreground"><SciencePictureOrRowsBlock isRows={turn.isTable} rows="Table" onTurn={turn.onTurn} /></div>}
        </div>
      )}
    </div>
  )
}

/** Under a chart: its caption, a sentence that belongs to the whole figure, then its footnotes, each about one mark or word in it. */
export function ScienceFootBlock({ caption, notes = [], className }: { caption?: ReactNode; notes?: readonly ReactNode[]; className?: string }) {
  const said = notes.filter(Boolean)
  if (!caption && said.length === 0) return null
  return (
    <div className={cn('space-y-2', className)}>
      {caption && <p className="text-body tabular-nums">{caption}</p>}
      {said.length > 0 && <div className="space-y-0.5 text-caption tabular-nums text-muted-foreground">{said.map((note, at) => <p key={at}>{note}</p>)}</div>}
    </div>
  )
}
