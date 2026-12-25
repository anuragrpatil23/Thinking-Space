import { useId, type ReactNode } from 'react'
import { ViewTabsBlock, type ViewTabBlock } from '@/components/lego_blocks/units/ui/ViewTabsBlock'
import { WORKSPACE_PANEL_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { cn } from '@/lib/utils'

// The strip covers the card's first corner, and the other one too where it is as wide as the card and slides.
const UNDER_THE_STRIP = "rounded-tl-none group-has-[[data-cut]:not([data-cut=''])]/card:rounded-tr-none"

/** One card with its sections as tabs standing on its upper edge: the open one and the card are one surface. */
export function TabbedCardBlock<Id extends string>({ tabs, value, onChange, ariaLabel, children, fills = false, className }: {
  tabs: Array<ViewTabBlock & { id: Id }>
  value: Id
  onChange: (id: Id) => void
  /** What the tabs are of, for a screen reader: "About the plant". */
  ariaLabel: string
  /** The open section, straight on the card: no card of its own. */
  children: ReactNode
  /** The card takes the height a column (flex) has left. */
  fills?: boolean
  /** On the card. */
  className?: string
}) {
  const id = useId()
  return (
    <div className={cn('group/card min-w-0', fills && 'flex min-h-0 flex-1 flex-col')}>
      <ViewTabsBlock look="standing" tabs={tabs} value={value} onChange={next => onChange(next as Id)} ariaLabel={ariaLabel} panelId={id} />
      <div id={id} role="tabpanel" aria-label={tabs.find(tab => tab.id === value)?.label} className={cn(WORKSPACE_PANEL_CLASS_BLOCK, 'overflow-clip', UNDER_THE_STRIP, fills && 'flex min-h-0 flex-1 flex-col', className)}>{children}</div>
    </div>
  )
}
