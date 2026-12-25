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
 * edge: the choices at the left, the title in the middle with its quiet line
 * under it, chart or table at the right. Where that is too narrow the title
 * comes first and the choices stand in one row under it.
 */
export function ScienceHeadBlock({ title, subtitle, choices, extras, turn, className }: {
  title: string
  subtitle?: ReactNode
  choices?: ReactNode
  /** At the right: what can be added to the picture, as tick boxes. */
  extras?: ReactNode
  turn?: { isTable: boolean; onTurn: (isTable: boolean) => void }
  className?: string
}) {
  const hasRow = Boolean(choices || extras || turn)
  return (
    <div className={cn('[container-type:inline-size]', className)}>
      <div className={cn('grid items-center gap-x-2', hasRow && 'grid-cols-[minmax(0,1fr)_auto] [@container(min-width:720px)]:grid-cols-[1fr_auto_1fr]')}>
        <h3 className={cn(SCIENCE_TITLE_CLASS_BLOCK, 'text-balance text-center', hasRow && 'col-span-full [@container(min-width:720px)]:col-span-1 [@container(min-width:720px)]:col-start-2 [@container(min-width:720px)]:row-start-1')}>{title}</h3>
        {subtitle && <p className={cn(SCIENCE_SUBTITLE_CLASS_BLOCK, 'col-span-full text-balance text-center [@container(min-width:720px)]:row-start-2')}>{subtitle}</p>}
        {hasRow && <div data-not-text="" className="col-start-1 mt-2.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 whitespace-nowrap [@container(min-width:720px)]:flex-nowrap [@container(min-width:720px)]:row-start-1 [@container(min-width:720px)]:mt-0">{choices}</div>}
        {(extras || turn) && <div data-not-text="" className="col-start-2 mt-2.5 flex items-center gap-0.5 justify-self-end whitespace-nowrap text-muted-foreground [@container(min-width:720px)]:col-start-3 [@container(min-width:720px)]:row-start-1 [@container(min-width:720px)]:mt-0">{extras}{turn && <SciencePictureOrRowsBlock isRows={turn.isTable} rows="Table" onTurn={turn.onTurn} />}</div>}
      </div>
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
