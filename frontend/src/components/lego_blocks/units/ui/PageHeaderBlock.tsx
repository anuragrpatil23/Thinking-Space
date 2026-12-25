import type { ReactNode } from 'react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { ActionBarBlock, IconButtonBlock, type TabActionBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { ViewTabsBlock, type ViewTabBlock } from '@/components/lego_blocks/units/ui/ViewTabsBlock'
import { cn } from '@/lib/utils'

/**
 * The header of one thing that has more than one view, over a page, a pane or a sheet: what it is, large; what can be
 * done with it, as icons at the right; and its views as tabs, on the one hairline that ends it. It never scrolls away.
 * It is the header alone: what it stands over, and how that scrolls, is the page's.
 */
export function PageHeaderBlock({ title, titleBox, path, mark, label, detail, actions, maxButtons, trailing, back, onExpand, onClose, tabs, className }: {
  /** Two lines at most, the whole of it in the tooltip; four where a finger has none. */
  title: string
  /** In place of the title while it is written: a box that types in the title's own type. */
  titleBox?: ReactNode
  /** What it sits in, small over the title: a PathBlock, a word. */
  path?: ReactNode
  /** Before the title: an InitialMarkBlock, a logo. */
  mark?: ReactNode
  /** How it stands: a ChipBadgeBlock ("Settled"). */
  label?: ReactNode
  /** A quiet line under the title. */
  detail?: ReactNode
  /** The primary one keeps its words, the others are icons; past `maxButtons` they are behind the dots. */
  actions?: TabActionBlock[]
  maxButtons?: number
  /** Small things of the page's own after the actions: how far one is in a list. */
  trailing?: ReactNode
  /** Where it was opened from, when that is not on screen. */
  back?: { label: string; onClick: () => void } | null
  onExpand?: () => void
  onClose?: () => void
  /** Its views. `ariaLabel` says what they are of. */
  tabs?: { items: ViewTabBlock[]; value: string; onChange: (id: string) => void; ariaLabel: string; panelId?: string }
  /** Its sides are 20px; give a page with others its own (`px-6`), and what stands under it lines up. */
  className?: string
}) {
  const hasLine = Boolean(path || label)
  const name = titleBox ? <div className="min-w-0 flex-1 text-heading font-bold leading-snug tracking-tight text-foreground">{titleBox}</div> : <h2 title={title} className={cn('line-clamp-2 [@media(pointer:coarse)]:line-clamp-4 text-heading font-bold leading-snug tracking-tight text-foreground [overflow-wrap:anywhere]', !hasLine && 'min-w-0 flex-1 py-0.5')}>{title}</h2>
  return (
    <header className={cn('shrink-0 border-b border-border bg-sheet px-5', className)}>
      <div className={cn('flex items-center gap-3 pt-2', tabs ? 'pb-1' : 'pb-2.5')}>
        {mark && <div className="shrink-0">{mark}</div>}
        <div className="min-w-0 flex-1">
          {/* The actions stand on the first line, so that a long title has the whole width under it; in a narrow pane on one of their own. */}
          <div className="flex min-h-8 flex-wrap items-center gap-x-2">
            {back && <IconButtonBlock icon={APP_ICONS.back} label={back.label} onClick={back.onClick} className="-ml-2" />}
            {hasLine
              ? <div className="flex min-h-8 min-w-0 flex-[1_1_9rem] flex-wrap items-center gap-x-2.5 text-body text-muted-foreground">{path && <div className="flex min-w-0 max-w-full">{path}</div>}{label && <span className="min-w-0">{label}</span>}</div>
              : name}
            <div className="ml-auto flex shrink-0 items-center gap-1 text-body text-muted-foreground">
              {trailing}
              {actions && <ActionBarBlock look="icons" maxButtons={maxButtons} actions={actions} />}
              {onExpand && <IconButtonBlock icon={APP_ICONS.expand} label="Open on its own page" onClick={onExpand} />}
              {onClose && <IconButtonBlock icon={APP_ICONS.close} label="Close" onClick={onClose} />}
            </div>
          </div>
          {hasLine && name}
          {detail && <div className="mt-0.5 text-label text-muted-foreground">{detail}</div>}
        </div>
      </div>
      {tabs && <ViewTabsBlock look="underlined" className="-mb-px" tabs={tabs.items} value={tabs.value} onChange={tabs.onChange} ariaLabel={tabs.ariaLabel} panelId={tabs.panelId} />}
    </header>
  )
}
