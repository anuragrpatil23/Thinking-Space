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

/** For a choice that is long: on a phone it stands in a line of its own under the row, which keeps the chart's buttons beside the first. */
export const SCIENCE_CHOICE_UNDER_CLASS_BLOCK = 'max-sm:order-2 max-sm:basis-full'

/**
 * The head of a chart on a page's own card, where there are no tabs on its
 * edge: the title in the middle with its quiet line under it, then one row
 * close over the chart, the choices at the left; at the right chart or table,
 * then the chart's own buttons. A card whose tab is the title has the row alone.
 */
export function ScienceHeadBlock({ title, subtitle, choices, turn, tools, className }: {
  title?: string
  subtitle?: ReactNode
  choices?: ReactNode
  turn?: { isTable: boolean; onTurn: (isTable: boolean) => void }
  tools?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('min-w-0', className)}>
      {title && <h3 className={cn(SCIENCE_TITLE_CLASS_BLOCK, 'text-balance text-center')}>{title}</h3>}
      {subtitle && <p className={cn(SCIENCE_SUBTITLE_CLASS_BLOCK, 'text-balance text-center')}>{subtitle}</p>}
      {(choices || turn || tools) && (
        <div data-not-text="" className={cn('flex items-center gap-x-3 gap-y-1.5 max-sm:flex-wrap max-sm:gap-x-1.5', title && (choices || turn ? 'mt-4' : 'mt-1'))}>
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 max-sm:contents">{choices}</div>
          {(turn || tools) && (
            <div className="-mr-2 ml-auto flex shrink-0 items-center gap-0.5 text-muted-foreground max-sm:gap-0">
              {turn && <SciencePictureOrRowsBlock isRows={turn.isTable} rows="Table" onTurn={turn.onTurn} />}
              {turn && tools && <span aria-hidden className="mx-1 h-4 w-px shrink-0 bg-border" />}
              {tools}
            </div>
          )}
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
