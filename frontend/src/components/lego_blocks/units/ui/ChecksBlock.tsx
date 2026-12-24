import type { ReactNode } from 'react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { cn } from '@/lib/utils'

export interface CheckStepBlock {
  key: string
  label: string
  isDone: boolean
  /** At the right: who and when. */
  meta?: ReactNode
  /** A second, smaller line: a reason. */
  detail?: ReactNode
  /** Shown when the pointer rests on it. */
  hint?: string
}

const Mark = ({ isDone, isOff = false, className }: { isDone: boolean; isOff?: boolean; className: string }) => (isDone
  ? <APP_ICONS.done aria-hidden className={cn(className, isOff ? 'text-muted-foreground' : 'text-success-strong')} />
  : <span aria-hidden className={cn(className, 'rounded-full border-2 border-muted-foreground/40')} />)

/**
 * What something has to pass, in a box that changes in place, as GitHub shows the checks of a pull request: how it
 * stands in one bold line, and under it every step, those still to come too. For a few steps that others do; one the
 * person ticks off is a CheckboxBlock.
 */
export function ChecksBlock({ title, detail, state, steps }: {
  title: string
  /** Under the title: what comes next, or when it was over. */
  detail?: ReactNode
  /** `open`: something is still to come; `done`; `off`: it no longer counts, and is grey. */
  state: 'open' | 'done' | 'off'
  steps: CheckStepBlock[]
}) {
  const isOff = state === 'off'
  return (
    <section aria-label={title} className="overflow-hidden rounded-panel border border-border">
      <div className="flex items-center gap-3 px-4 py-3">
        <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full', state === 'done' ? 'bg-success-vivid/10' : 'bg-muted')}><Mark isDone={state === 'done'} className="h-5 w-5" /></span>
        <div className="min-w-0">
          <p className={cn('text-reading font-semibold', isOff ? 'text-muted-foreground' : 'text-foreground')}>{title}</p>
          {detail && <p className="text-label text-muted-foreground">{detail}</p>}
        </div>
      </div>
      <ul className="border-t border-border/60 py-1">
        {steps.map(step => (
          <li key={step.key} title={step.hint} className="flex gap-3 px-4 py-1.5 text-body">
            <span className="flex h-5 w-9 shrink-0 items-center justify-center"><Mark isDone={step.isDone} isOff={isOff} className="h-4 w-4" /></span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className={isOff || !step.isDone ? 'text-muted-foreground' : 'text-foreground'}>{step.label}<span className="sr-only">{step.isDone ? ', done' : ', still to come'}</span></span>
                {step.meta && <span className="min-w-0 text-label text-muted-foreground [overflow-wrap:anywhere]">{step.meta}</span>}
              </div>
              {step.detail && <p className="text-label text-muted-foreground">{step.detail}</p>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
