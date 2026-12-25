// A strip of tabs over the one view they share: a table's sheets, a record's pages. Its things can be many and
// can be the person's own; two to five fixed choices are WorkspaceSegmentedBlock, filters are ChipBlock
// (docs/contracts/UI-STYLES.md, "Tabs, a segmented control or chips"). The strip has no ground or line of its own:
// the underlined look stands on the line of the header it is in (PageHeaderBlock).

import { useLayoutEffect, type KeyboardEvent } from 'react'
import { Plus, type LucideIcon } from 'lucide-react'
import { useCutEdgesBlock } from '@/components/lego_blocks/hooks/shared/useCutEdgesBlock'
import { cn } from '@/lib/utils'
import { FOCUS_RING_CLASS_BLOCK, SELECTED_CLASS_BLOCK } from './selectedStyleBlock'
import { CARD_TAB_CLASS_BLOCK, KeepWidthBlock } from './WorkspacePartsBlock'

export interface ViewTabBlock {
  id: string
  label: string
  icon?: LucideIcon
  count?: number
  disabled?: boolean
  /** On hover; a long name is cut off, so without one it is the name. */
  title?: string
}

const TAB = cn(
  'ltm-touch-reach inline-flex h-7 max-w-56 shrink-0 items-center gap-1 rounded-tab border px-2.5 text-label [@media(pointer:coarse)]:h-8 [@media(pointer:coarse)]:px-3 [@media(pointer:coarse)]:text-body',
  'transition-[color,background-color] duration-100 ease-out motion-reduce:transition-none',
  FOCUS_RING_CLASS_BLOCK,
)
// Words at full strength: faint ones with a faint edge would read as switched off.
const QUIET = 'border-border text-foreground enabled:hover:bg-foreground/[0.05] enabled:active:bg-foreground/[0.1] disabled:border-border/60 disabled:text-muted-foreground/70'
// Switched off, the picked one keeps a pale fill and its weight, so it still shows where you are. It gets the faint
// edge as well: a fill without one is a working button's.
const PICKED = `${SELECTED_CLASS_BLOCK} border-transparent disabled:border-border/60 disabled:bg-foreground/[0.05] disabled:text-muted-foreground/70 disabled:shadow-none`

const UNDERLINED = cn(
  'ltm-touch-reach inline-flex h-9 max-w-56 shrink-0 items-center gap-1.5 border-b-2 px-0.5 text-body [@media(pointer:coarse)]:h-11',
  'transition-colors duration-100 ease-out motion-reduce:transition-none',
  FOCUS_RING_CLASS_BLOCK, 'focus-visible:ring-inset',
)
const underlinedLook = (isPicked: boolean) => (isPicked
  ? 'border-foreground font-medium text-foreground'
  : 'border-transparent text-muted-foreground enabled:hover:text-foreground disabled:opacity-60')

// On the card's upper edge: one grey strip, so that the closed ones read as tabs and not as loose words, and in it the
// picked one in the card's own colour, which opens into the card. A thin line parts two closed ones.
const STANDING_STRIP = 'rounded-t-[calc(var(--radius)+3px)] bg-foreground/[0.055] bg-clip-content px-px pt-px dark:bg-foreground/[0.045]'
const STANDING = cn(
  'relative inline-flex h-[38px] max-w-56 shrink-0 items-center gap-1.5 px-4 text-body [@media(pointer:coarse)]:h-11',
  FOCUS_RING_CLASS_BLOCK, 'focus-visible:ring-inset',
)
const standingLook = (isPicked: boolean) => (isPicked
  ? `${CARD_TAB_CLASS_BLOCK} font-semibold text-foreground`
  : cn(
    'rounded-t-panel text-muted-foreground transition-colors duration-100 enabled:hover:text-foreground disabled:opacity-60 motion-reduce:transition-none',
    '[[aria-selected=false]+&]:before:absolute [[aria-selected=false]+&]:before:left-0 [[aria-selected=false]+&]:before:h-4 [[aria-selected=false]+&]:before:w-px [[aria-selected=false]+&]:before:bg-foreground/[0.14]',
  ))
const lookOf = (look: 'raised' | 'underlined' | 'standing', isPicked: boolean) => (look === 'raised' ? cn(TAB, isPicked ? PICKED : QUIET) : look === 'standing' ? cn(STANDING, standingLook(isPicked)) : cn(UNDERLINED, underlinedLook(isPicked)))

export function ViewTabsBlock({ tabs, value, onChange, ariaLabel, look = 'raised', add, panelId, className }: {
  tabs: ViewTabBlock[]
  value: string
  onChange: (id: string) => void
  /** What the tabs are of, for a screen reader: "Sheets". */
  ariaLabel: string
  /** `underlined` for the views of a whole page or panel, in its header; `raised` for things that share a part of a page; `standing` on a card (TabbedCardBlock). */
  look?: 'raised' | 'underlined' | 'standing'
  /** A last one that makes a new tab: "Sheet" shows as "+ Sheet". It stays in view while the tabs scroll. */
  add?: { label: string; onAdd: () => void; disabled?: boolean }
  /** The id of the element the tabs change, when it has one. */
  panelId?: string
  className?: string
}) {
  const { ref: strip, onScroll } = useCutEdgesBlock(tabs.length)
  const open = tabs.filter(tab => !tab.disabled)
  // Tab goes to the picked one, and past the strip; the arrows move inside it.
  const stop = open.some(tab => tab.id === value) ? value : open[0]?.id

  // Only the strip scrolls: scrollIntoView would move the page as well.
  useLayoutEffect(() => {
    const box = strip.current
    const picked = box?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (!box || !picked) return
    const [left, right] = [picked.offsetLeft - 24, picked.offsetLeft + picked.offsetWidth + 24]
    if (left < box.scrollLeft) box.scrollLeft = left
    else if (right > box.scrollLeft + box.clientWidth) box.scrollLeft = right - box.clientWidth
  }, [strip, value, tabs.length])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || open.length === 0) return
    const at = open.findIndex(tab => tab.id === (event.target as HTMLElement).dataset.tab)
    const next = event.key === 'ArrowRight' ? (at + 1) % open.length
      : event.key === 'ArrowLeft' ? (at <= 0 ? open.length : at) - 1
        : event.key === 'Home' ? 0
          : event.key === 'End' ? open.length - 1 : -1
    if (next < 0) return
    event.preventDefault()
    const { id } = open[next]
    strip.current?.querySelectorAll<HTMLElement>('[role="tab"]').forEach(tab => { if (tab.dataset.tab === id) tab.focus({ preventScroll: true }) })
    if (id !== value) onChange(id)
  }

  return (
    <div className={cn('flex min-w-0 max-w-full items-center', look === 'raised' && '-m-1', look === 'standing' && 'relative z-10 -mx-px', className)}>
      {/* 4px of its own on every side, or the ring and the shadow are cut off where it scrolls. */}
      <div
        ref={strip}
        role="tablist"
        aria-label={ariaLabel}
        onKeyDown={onKeyDown}
        onScroll={onScroll}
        className={cn('ltm-cut-edges relative flex min-w-0 items-center overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden', look === 'raised' ? 'gap-1 p-1' : look === 'standing' ? STANDING_STRIP : 'gap-5')}
      >
        {tabs.map(({ id, label, icon: Icon, count, disabled, title }) => {
          const isPicked = id === value
          return (
            <button
              key={id}
              type="button"
              role="tab"
              data-tab={id}
              aria-selected={isPicked}
              aria-controls={panelId}
              tabIndex={id === stop ? 0 : -1}
              disabled={disabled}
              title={title ?? label}
              onClick={() => { if (!isPicked) onChange(id) }}
              className={lookOf(look, isPicked)}
            >
              {Icon && <Icon aria-hidden className="h-3.5 w-3.5 shrink-0" />}
              <KeepWidthBlock truncate>{label}</KeepWidthBlock>
              {count !== undefined && <span className="shrink-0 font-normal tabular-nums">{count.toLocaleString()}</span>}
            </button>
          )
        })}
      </div>
      {add && (
        <button type="button" onClick={add.onAdd} disabled={add.disabled} aria-label={`Add ${add.label.toLowerCase()}`} className={cn(TAB, QUIET, 'mx-1 my-1')}>
          <Plus aria-hidden className="h-3.5 w-3.5 shrink-0" />{add.label}
        </button>
      )}
    </div>
  )
}
