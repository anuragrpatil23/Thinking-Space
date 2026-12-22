import { useMemo, useState } from 'react'
import { ArrowDownAZ, ArrowUpAZ } from 'lucide-react'
import { CheckboxBlock, SearchFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import type { TableFilterChoiceBlock } from '@/services/lego_blocks/units/tableFiltersBlock'
import { cn } from '@/lib/utils'

/**
 * The menu a table's heading opens to filter by that column, as Excel's
 * AutoFilter: sort, a search over the values, (Select all), each value with a
 * tick box and its count, Clear filter. Ticking applies at once. Under the
 * heading on a computer; a sheet from the bottom on a phone. DataTableBlock
 * opens it; nothing else should.
 */
export default function DataTableFilterMenuBlock({
  title,
  anchor,
  choices,
  ticked,
  label,
  onTick,
  onSort,
  onClose,
  asSheet,
}: {
  title: string
  /** The heading it hangs under. */
  anchor: Element
  choices: TableFilterChoiceBlock[]
  /** The values ticked; `null` when the column is not filtered (everything ticked). */
  ticked: readonly string[] | null
  label: (value: string) => string
  /** The values ticked now; `null` to clear the column's filter. */
  onTick: (next: string[] | null) => void
  onSort?: (direction: 'asc' | 'desc') => void
  onClose: () => void
  asSheet: boolean
}) {
  const [words, setWords] = useState('')
  const isTicked = (value: string) => ticked === null || ticked.includes(value)
  const named = (value: string) => (value === '' ? '(Blanks)' : label(value))
  const visible = useMemo(() => {
    const find = words.trim().toLowerCase()
    return find ? choices.filter(choice => named(choice.value).toLowerCase().includes(find)) : choices
  }, [choices, words]) // eslint-disable-line react-hooks/exhaustive-deps -- `named` follows `label`, given once per open

  const all = choices.map(choice => choice.value)
  const allVisibleTicked = visible.length > 0 && visible.every(choice => isTicked(choice.value))
  const tickAll = (next: boolean) => {
    const current = ticked === null ? all : [...ticked]
    const shownValues = new Set(visible.map(choice => choice.value))
    onTick(next ? [...new Set([...current, ...shownValues])] : current.filter(value => !shownValues.has(value)))
  }
  const tick = (value: string, next: boolean) => {
    const current = ticked === null ? all : [...ticked]
    onTick(next ? [...current, value] : current.filter(entry => entry !== value))
  }

  const sortButton = (direction: 'asc' | 'desc') => {
    const Icon = direction === 'asc' ? ArrowDownAZ : ArrowUpAZ
    return (
      <button
        type="button"
        onClick={() => { onSort?.(direction); onClose() }}
        className="flex w-full items-center gap-2 rounded-control px-2.5 py-1.5 text-left text-body text-foreground hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
      >
        <Icon aria-hidden className="h-4 w-4 text-muted-foreground" />
        {direction === 'asc' ? 'Sort A to Z' : 'Sort Z to A'}
      </button>
    )
  }

  return (
    <PopoverBlock
      anchor={anchor}
      onClose={onClose}
      label={`Filter by ${title}`}
      width={280}
      maxHeight={() => Math.min(480, window.innerHeight * 0.8)}
      scroll={false}
      asSheet={asSheet}
      className={cn('p-1.5', asSheet ? 'rounded-t-panel' : 'rounded-control')}
    >
      {onSort && (
        <div className="border-b border-border/70 pb-1">
          {sortButton('asc')}
          {sortButton('desc')}
        </div>
      )}
      <div className="px-1 pb-1 pt-2">
        <SearchFieldBlock value={words} onChange={setWords} placeholder="Search" autoFocus={!asSheet} className="max-w-none" />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1">
        {visible.length > 0 ? (
          <>
            <label className="flex items-center gap-2.5 rounded-control px-1.5 py-1.5 text-body hover:bg-muted">
              <CheckboxBlock checked={allVisibleTicked} onChange={tickAll} ariaLabel={words.trim() ? 'Select all search results' : 'Select all'} />
              <span className="font-medium">{words.trim() ? '(Select all search results)' : '(Select all)'}</span>
            </label>
            {visible.map(choice => (
              <label key={choice.value} className="flex items-center gap-2.5 rounded-control px-1.5 py-1.5 text-body hover:bg-muted">
                <CheckboxBlock checked={isTicked(choice.value)} onChange={next => tick(choice.value, next)} ariaLabel={named(choice.value)} />
                <span className={cn('min-w-0 flex-1 truncate', choice.value === '' && 'text-muted-foreground')}>{named(choice.value)}</span>
                <span className="shrink-0 tabular-nums text-caption text-muted-foreground">{choice.count.toLocaleString()}</span>
              </label>
            ))}
          </>
        ) : (
          <p className="px-1.5 py-3 text-body text-muted-foreground">{choices.length ? 'Nothing matches.' : 'No values to filter by.'}</p>
        )}
      </div>
      <div className="mt-1 border-t border-border/70 px-1 pt-1.5">
        <button
          type="button"
          disabled={ticked === null}
          onClick={() => onTick(null)}
          className="w-full rounded-control px-1.5 py-1.5 text-left text-body text-foreground hover:bg-muted focus-visible:bg-muted focus-visible:outline-none disabled:cursor-default disabled:text-muted-foreground disabled:hover:bg-transparent"
        >
          Clear filter
        </button>
      </div>
    </PopoverBlock>
  )
}
