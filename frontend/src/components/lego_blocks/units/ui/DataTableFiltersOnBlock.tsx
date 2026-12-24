import type { ReactNode } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'

export interface TableFilterSaidBlock { key: string; name: string; words: string; canOpen?: boolean }

/** What the shared table is filtered by, in one line at the top of its card: each can be taken off. */
export function DataTableFiltersOnBlock({ filters, count, isBare, onOpen, onClear, onClearAll, onKeep }: {
  filters: TableFilterSaidBlock[]
  /** How many rows are left, where no bar says it. */
  count?: ReactNode
  isBare: boolean
  /** Opens its values. Left out where they cannot be. */
  onOpen?: (key: string, anchor: Element) => void
  onClear: (key: string) => void
  onClearAll: () => void
  /** Gives what shows now a name. Left out where it has one. */
  onKeep?: (anchor: Element) => void
}) {
  return (
    <div data-not-text="" className={`flex shrink-0 items-center gap-2 text-body ${isBare ? 'pb-2' : 'border-b border-border/70 px-3.5 py-2'}`}>
      <div role="group" aria-label="Filters" className="ltm-table-line min-w-0">
        {filters.map(filter => (
          <ChipBlock key={filter.key} on size="sm" onClick={onOpen && filter.canOpen !== false ? event => onOpen(filter.key, event.currentTarget) : undefined} onRemove={() => onClear(filter.key)} removeLabel={`Clear the filter on ${filter.name}`}>
            {filter.name}: {filter.words}
          </ChipBlock>
        ))}
      </div>
      <Button variant="link" size="sm" onClick={onClearAll}>Clear</Button>
      {onKeep && <Button variant="link" size="sm" onClick={event => onKeep(event.currentTarget)}>Keep as a view</Button>}
      {count && <span className="ml-auto shrink-0 text-muted-foreground">{count}</span>}
    </div>
  )
}
