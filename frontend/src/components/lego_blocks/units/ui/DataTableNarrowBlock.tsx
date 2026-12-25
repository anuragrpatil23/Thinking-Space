import { useEffect, useRef } from 'react'
import { ListFilter, ListTree } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'

/** The round behind an icon stays clear of the card's line; what can be pressed is as large as ever. */
export const TABLE_BAR_ROUND_BLOCK = 'rounded-full border-2 border-transparent bg-clip-padding'

export interface TableNarrowBlock {
  find: string
  onFind?: (words: string) => void
  /** The field is open. */
  isFinding: boolean
  onFinding: (isOpen: boolean) => void
  /** How many columns are filtered. */
  filters: number
  onFilter?: (anchor: Element) => void
  isFilterOpen: boolean
  /** What the rows are divided by now. */
  group?: string
  onGroup?: (anchor: Element) => void
  isGroupOpen: boolean
}

/** Filter, Group and Find of the shared table's bar: what narrows and divides its rows. */
export function DataTableNarrowBlock({ find, onFind, isFinding, onFinding, filters, onFilter, isFilterOpen, group, onGroup, isGroupOpen }: TableNarrowBlock) {
  const field = useRef<HTMLInputElement>(null)
  const from = useRef<Element | null>(null)
  useEffect(() => {
    if (!isFinding) return
    from.current = document.activeElement
    field.current?.focus()
  }, [isFinding])
  const close = () => {
    onFind?.('')
    onFinding(false)
    // Back to where the keyboard was: the table, or the icon.
    if (from.current instanceof HTMLElement) from.current.focus({ preventScroll: true })
  }
  return (
    <>
      {onFilter && (
        <ChipBlock clear aria-label={filters > 0 ? `Filter, ${filters} on` : 'Filter'} title="Filter" aria-haspopup="dialog" aria-expanded={isFilterOpen} onClick={event => onFilter(event.currentTarget)} className="ltm-table-tool px-2 text-body">
          <span className="flex items-center gap-1 font-normal text-muted-foreground">
            <ListFilter aria-hidden className="ltm-table-tool-icon h-4 w-4" />
            <span className="ltm-table-tool-word">Filter</span>
            {filters > 0 && <b className="font-semibold text-foreground">{filters}</b>}
          </span>
        </ChipBlock>
      )}
      {onGroup && (
        <ChipBlock clear aria-label={group ? `Group: ${group}` : 'Group'} title={group ? `Group: ${group}` : 'Group'} aria-haspopup="menu" aria-expanded={isGroupOpen} onClick={event => onGroup(event.currentTarget)} className="ltm-table-tool px-2 text-body">
          <span className="flex items-center gap-1 font-normal text-muted-foreground">
            <ListTree aria-hidden className="ltm-table-tool-icon h-4 w-4" />
            <span className="ltm-table-tool-word flex max-w-56 gap-1">Group{group && <>: <b className="min-w-0 truncate font-semibold text-foreground">{group}</b></>}</span>
          </span>
        </ChipBlock>
      )}
      {onFind && (
        <IconButtonBlock
          icon={APP_ICONS.search}
          label="Find in the table"
          aria-expanded={isFinding}
          // The field keeps the focus, so that leaving it does not close what this press closes.
          onMouseDown={event => event.preventDefault()}
          onClick={() => (isFinding ? close() : onFinding(true))}
          className={TABLE_BAR_ROUND_BLOCK}
        />
      )}
      {onFind && isFinding && (
        <InputBlock
          ref={field}
          bare
          type="search"
          value={find}
          placeholder="Find in the table"
          aria-label="Find"
          onChange={event => onFind(event.target.value)}
          onBlur={() => { if (find.trim() === '') { onFind(''); onFinding(false) } }}
          onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close() } }}
          className="ltm-table-find min-w-[60px] px-1.5 text-body"
        />
      )}
    </>
  )
}
