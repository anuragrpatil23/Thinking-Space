import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowDownAZ, ArrowUpAZ } from 'lucide-react'
import { CheckboxBlock, SearchFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import type { TableFilterChoiceBlock } from '@/services/lego_blocks/units/tableFiltersBlock'
import { cn } from '@/lib/utils'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'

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
  /** The heading's box, for where the menu opens. */
  anchor: DOMRect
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
  const menuRef = useRef<HTMLDivElement>(null)
  const [words, setWords] = useState('')
  const isTicked = (value: string) => ticked === null || ticked.includes(value)
  const named = (value: string) => (value === '' ? '(Blanks)' : label(value))
  const visible = useMemo(() => {
    const find = words.trim().toLowerCase()
    return find ? choices.filter(choice => named(choice.value).toLowerCase().includes(find)) : choices
  }, [choices, words]) // eslint-disable-line react-hooks/exhaustive-deps -- `named` follows `label`, given once per open

  // Deaf to keys while its place is hidden behind another (the shell keeps places mounted).
  const shownRef = useRouteActivityListenerBlock(() => {})
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || !menuRef.current?.contains(event.target)) onClose()
    }
    const onKeyDown = (event: KeyboardEvent) => { if (!shownRef.current) return; if (event.key === 'Escape') { event.stopPropagation(); onClose() } }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [onClose, shownRef])

  // Kept inside the window: moved left, or above the heading, when there is no room.
  useLayoutEffect(() => {
    const menu = menuRef.current
    if (!menu || asSheet) return
    const box = menu.getBoundingClientRect()
    const left = Math.max(8, Math.min(anchor.left, window.innerWidth - box.width - 8))
    const below = anchor.bottom + 4
    const top = below + box.height > window.innerHeight - 8 ? Math.max(8, anchor.top - box.height - 4) : below
    menu.style.left = `${left}px`
    menu.style.top = `${top}px`
  }, [anchor, asSheet, visible.length])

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

  return createPortal(
    <div
      ref={menuRef}
      role="dialog"
      aria-label={`Filter by ${title}`}
      className={cn(
        'ltm-popover fixed z-[90] flex flex-col p-1.5',
        asSheet ? 'inset-x-0 bottom-0 max-h-[75vh] rounded-t-panel pb-[max(0.75rem,env(safe-area-inset-bottom))]' : 'w-[280px] max-h-[min(480px,80vh)] rounded-control',
      )}
      style={asSheet ? undefined : { left: anchor.left, top: anchor.bottom + 4 }}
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
            <label className="flex cursor-pointer items-center gap-2.5 rounded-control px-1.5 py-1.5 text-body hover:bg-muted">
              <CheckboxBlock checked={allVisibleTicked} onChange={tickAll} ariaLabel={words.trim() ? 'Select all search results' : 'Select all'} />
              <span className="font-medium">{words.trim() ? '(Select all search results)' : '(Select all)'}</span>
            </label>
            {visible.map(choice => (
              <label key={choice.value} className="flex cursor-pointer items-center gap-2.5 rounded-control px-1.5 py-1.5 text-body hover:bg-muted">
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
    </div>,
    document.body,
  )
}
