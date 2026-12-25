import { useId, type ReactNode } from 'react'
import { ViewTabsBlock, type ViewTabBlock } from '@/components/lego_blocks/units/ui/ViewTabsBlock'
import { WORKSPACE_PANEL_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { cn } from '@/lib/utils'

// Slid to its end, the last tab stands on the card's other corner.
const AT_THE_END = 'group-has-[[data-cut=left]>[aria-selected=true]:last-child]/card:rounded-tr-none'

/** One card with its sections as tabs standing on its upper edge: the open one and the card are one surface. */
export function TabbedCardBlock<Id extends string>({ tabs, value, onChange, ariaLabel, children, className }: {
  tabs: Array<ViewTabBlock & { id: Id }>
  value: Id
  onChange: (id: Id) => void
  /** What the tabs are of, for a screen reader: "About the plant". */
  ariaLabel: string
  /** The open section, straight on the card: no card of its own. */
  children: ReactNode
  /** On the card. */
  className?: string
}) {
  const id = useId()
  return (
    <div className="group/card min-w-0">
      <ViewTabsBlock look="standing" tabs={tabs} value={value} onChange={next => onChange(next as Id)} ariaLabel={ariaLabel} panelId={id} />
      <div id={id} role="tabpanel" aria-label={tabs.find(tab => tab.id === value)?.label} className={cn(WORKSPACE_PANEL_CLASS_BLOCK, 'overflow-clip', value === tabs[0]?.id && 'rounded-tl-none', AT_THE_END, className)}>{children}</div>
    </div>
  )
}
