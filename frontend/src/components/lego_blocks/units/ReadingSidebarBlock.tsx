import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

/* The Reading tab's views, in the F9 / si-research sidebar's look: a 220px
   column, the view on screen dark. On a narrow screen there is no room for a
   column, so the same views are a row across the top. */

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
      <nav
        aria-label="Reading"
        className={cn('hidden h-full w-[220px] shrink-0 overflow-y-auto border-r border-border/60 bg-background/40 px-2.5 py-4', !collapsed && 'md:block')}
      >
        <p className="mb-1.5 px-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">Reading</p>
        <ul className="space-y-0.5">
          {items.map((item) => {
            const Icon = item.icon
            const active = item.id === activeId
            return (
              <li key={item.id}>
                <button
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => onSelect(item.id)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors',
                    active ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900' : 'hover:bg-zinc-200/60 dark:hover:bg-zinc-800',
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {item.label}
                  {typeof item.count === 'number' && item.count > 0 && (
                    <span className={cn('ml-auto tabular-nums text-[12px]', active ? 'opacity-70' : 'text-zinc-500 dark:text-zinc-400')}>
                      {item.count}
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      <nav
        aria-label="Reading"
        className="flex shrink-0 gap-1 overflow-x-auto border-b border-border/60 bg-background/40 px-3 py-2 md:hidden"
      >
        {items.map((item) => {
          const Icon = item.icon
          const active = item.id === activeId
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onSelect(item.id)}
              className={cn(
                'flex min-h-[40px] shrink-0 items-center gap-2 rounded-lg px-3 text-[13px] transition-colors',
                active ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900' : 'hover:bg-zinc-200/60 dark:hover:bg-zinc-800',
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {item.label}
            </button>
          )
        })}
      </nav>
    </>
  )
}
