import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ViewTabsBlock } from '@/components/lego_blocks/units/ui/ViewTabsBlock'
import { WorkspaceSidebarBlock } from '@/components/lego_blocks/units/ui/WorkspaceSidebarBlock'

/* The Reading tab's views: on a wide screen the shared workspace sidebar
   (WorkspaceSidebarBlock), on a narrow one a row across the top, since there
   is no room for a column. */

export interface ReadingSidebarItemBlock {
  id: string
  label: string
  icon: LucideIcon
  /** A count beside the label; omitted when there is nothing to count. */
  count?: number
}

export default function ReadingSidebarBlock({ items, activeId, onSelect, collapsed = false }: {
  items: readonly ReadingSidebarItemBlock[]
  activeId: string
  onSelect: (id: string) => void
  /** The column is put away (the top bar's button). The narrow screen's row of views stays: it is the only way between them there. */
  collapsed?: boolean
}) {
  return (
    <>
      <div className={cn('hidden h-full w-[220px] shrink-0 overflow-y-auto border-r border-border/60 ltm-window-part ltm-sidebar-ground bg-background/40 px-2.5 py-4', !collapsed && 'md:block')}>
        <WorkspaceSidebarBlock
          title="Reading"
          ariaLabel="Reading"
          sections={[{
            id: 'views',
            label: 'Reading',
            items: items.map(item => ({
              id: item.id,
              label: item.label,
              icon: item.icon,
              trailing: typeof item.count === 'number' && item.count > 0 ? item.count : undefined,
              active: item.id === activeId,
              onSelect: () => onSelect(item.id),
            })),
          }]}
        />
      </div>

      <div className="shrink-0 border-b border-border/60 bg-background/40 px-3 py-2 md:hidden">
        <ViewTabsBlock ariaLabel="Reading" tabs={items.map(({ id, label, icon }) => ({ id, label, icon }))} value={activeId} onChange={onSelect} />
      </div>
    </>
  )
}
