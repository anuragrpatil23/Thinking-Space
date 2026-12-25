import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { Minus, Plus } from 'lucide-react'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import { cn } from '@/lib/utils'

export interface ContextMenuItemBlock {
  key: string
  label: string
  onClick: () => void
  disabled?: boolean
  destructive?: boolean
  /* Renders a checkmark column across the whole menu. Callers used to fake
     this by prefixing labels with '✓  ' or padding spaces, which does not line
     up in a proportional font and indents every row whether ticked or not. */
  checked?: boolean
  /* A number before the label, in a column of its own (a chapter's). */
  lead?: string
  /* A quiet fact at the right edge (how long it is). */
  detail?: string
  /* It is being done already: it cannot be picked again. A menu closes as it is picked, so what
     it was picked for shows it (the button it hangs from, a line on the tile or the row). */
  busy?: boolean
}

export interface ContextMenuSeparatorBlock {
  key: string
  kind: 'separator'
}

/** A quiet line under a group's rows, said and not pressed: how that group stands. `bad` draws it in red. */
export interface ContextMenuNoteBlock {
  key: string
  kind: 'note'
  text: string
  bad?: boolean
}

/** A value made less or more, such as a size. The menu stays open; a press on the value itself is `onReset`. */
export interface ContextMenuStepperBlock {
  key: string
  kind: 'stepper'
  label: string
  value: string
  /** Left out where it goes no further. */
  onLess?: () => void
  onMore?: () => void
  /** Left out while the value is the usual one. */
  onReset?: () => void
}

export type ContextMenuEntryBlock = ContextMenuItemBlock | ContextMenuSeparatorBlock | ContextMenuNoteBlock | ContextMenuStepperBlock

/** So long after a menu opened a scroll is still the tap that opened it. */
const TAP_MOVES_MS = 250

const isSeparatorBlock = (entry?: ContextMenuEntryBlock) => Boolean(entry && 'kind' in entry && entry.kind === 'separator')

/** A menu's row, for the other list that opens like one (SelectMenuBlock). */
export const MENU_ROW_CLASS_BLOCK = 'context-menu-item flex w-full appearance-none items-center rounded-[5px] px-2.5 py-1 text-left text-label leading-4 select-none outline-none'

/** The tick before the chosen one, in a column every row keeps. */
export function MenuTickBlock({ on }: { on?: boolean }) {
  return <span aria-hidden className="mr-1.5 w-[calc(0.75rem*var(--grow-text,1))] shrink-0 text-center">{on ? '✓' : ''}</span>
}

interface ContextMenuBlockProps {
  entries: ContextMenuEntryBlock[]
  /** Where the right-click was, or the button it drops from (its ref). */
  position: { x: number; y: number } | RefObject<HTMLElement | null>
  /** Which edge of the button it lines up with. */
  align?: 'start' | 'end'
  onClose: () => void
  /** The most of the window's height it may take. */
  maxShare?: number
}

/**
 * On the iPhone and iPad a disabled item is something this device cannot do (open in Finder, copy an
 * absolute path), so it is left out, as an iOS menu leaves it out; separators that end up at an
 * edge or next to each other go with it.
 */
export function entriesForThisDeviceBlock(entries: ContextMenuEntryBlock[], ios: boolean): ContextMenuEntryBlock[] {
  if (!ios) return entries
  const kept: ContextMenuEntryBlock[] = []
  for (const entry of entries) {
    const separator = isSeparatorBlock(entry)
    if (!separator && (entry as ContextMenuItemBlock).disabled) continue
    if (separator && (kept.length === 0 || isSeparatorBlock(kept[kept.length - 1]))) continue
    kept.push(entry)
  }
  while (isSeparatorBlock(kept[kept.length - 1])) kept.pop()
  return kept
}

export default function ContextMenuBlock({ entries: givenEntries, position, align, onClose, maxShare = 0.7 }: ContextMenuBlockProps) {
  const ios = typeof document !== 'undefined' && document.documentElement.hasAttribute('data-ltm-ios')
  const entries = entriesForThisDeviceBlock(givenEntries, ios)
  const listRef = useRef<HTMLDivElement | null>(null)
  // Its place hidden behind another (a key switched places): closed, as a click elsewhere would.
  const shown = useRouteActivityBlock()
  useEffect(() => { if (!shown) onClose() }, [shown, onClose])

  const atPoint = !('current' in position)
  /* The finger that held a row to open the menu lifts over it: that is not a press on what came up under it.
     It made a new drawing in the folder of a file held near the bottom of the screen. */
  const pressedHere = useRef(false)
  useEffect(() => {
    if (!atPoint) return
    /* The page moving under the menu leaves it pointing at nothing (one hung on a button follows
       it). A long menu scrolling its own list is not that. */
    const openedAt = performance.now()
    const onScroll = (event: Event) => {
      // Two fingers that tap also move a little: that opened the menu, it does not close it.
      if (performance.now() - openedAt < TAP_MOVES_MS) return
      if (event.target instanceof Node && listRef.current?.parentElement?.contains(event.target)) return
      onClose()
    }
    window.addEventListener('scroll', onScroll, true)
    return () => window.removeEventListener('scroll', onScroll, true)
  }, [onClose, atPoint])

  /* A long list opens at the row that is ticked, not at its top. */
  useLayoutEffect(() => {
    const menu = listRef.current?.parentElement
    const current = listRef.current?.querySelector<HTMLElement>('[data-checked]')
    if (menu && current && menu.scrollHeight > menu.clientHeight) {
      menu.scrollTop = current.offsetTop - (menu.clientHeight - current.offsetHeight) / 2
    }
  }, [])

  const hasChecks = entries.some((entry) => 'checked' in entry && entry.checked !== undefined)
  const hasLeads = entries.some((entry) => 'lead' in entry && entry.lead !== undefined)

  return (
    <PopoverBlock
      anchor={position}
      onClose={onClose}
      role="menu"
      align={align}
      gap={6}
      maxHeight={() => window.innerHeight * maxShare}
      maxWidth={480}
      className="context-menu-surface min-w-[220px] rounded-control p-[5px]"
    >
      <div ref={listRef} onPointerDownCapture={() => { pressedHere.current = true }}>
      {entries.map((entry) => {
        if ('kind' in entry && entry.kind === 'separator') {
          return <div key={entry.key} className="context-menu-divider my-1 border-t border-border/70" />
        }
        if ('kind' in entry && entry.kind === 'note') {
          return <p key={entry.key} title={entry.text} className={cn('context-menu-note truncate px-2.5 pb-1 pt-0.5 text-caption tabular-nums', entry.bad ? 'text-destructive' : 'text-muted-foreground')}>{entry.text}</p>
        }
        if ('kind' in entry && entry.kind === 'stepper') {
          const { key, label, value, onLess, onMore, onReset } = entry
          const step = (name: string, icon: typeof Minus, onClick?: () => void) => {
            const Icon = icon
            return <Button square size="sm" role="menuitem" aria-label={name} disabled={!onClick} onClick={onClick}><Icon /></Button>
          }
          return (
            <div key={key} role="group" aria-label={label} className="flex items-center py-0.5 pl-2.5 pr-1 text-label leading-4">
              {hasChecks && <MenuTickBlock />}
              <span className="mr-auto pr-6">{label}</span>
              {step(`${label}: less`, Minus, onLess)}
              <span className="min-w-[44px] text-center tabular-nums text-muted-foreground">
                {onReset ? <Button variant="link" size="sm" role="menuitem" aria-label={`${label}: ${value}, back to the usual`} onClick={onReset}>{value}</Button> : value}
              </span>
              {step(`${label}: more`, Plus, onMore)}
            </div>
          )
        }
        const item = entry as ContextMenuItemBlock
        const off = item.disabled || item.busy
        return (
          <button
            key={item.key}
            type="button"
            className={cn(
              MENU_ROW_CLASS_BLOCK,
              off && 'cursor-not-allowed opacity-40',
              !off && !item.destructive && 'text-foreground',
              !off && item.destructive && 'text-destructive',
            )}
            onClick={(event) => {
              if (atPoint && event.detail > 0 && !pressedHere.current) return // detail 0: a key
              item.onClick()
              onClose()
            }}
            data-label={item.label}
            onMouseDown={(e) => { if (!off) e.preventDefault() }}
            disabled={off}
            aria-busy={item.busy || undefined}
            role="menuitem"
            data-checked={item.checked || undefined}
          >
            {hasChecks && <MenuTickBlock on={item.checked} />}
            {hasLeads && <span className="mr-2.5 w-5 shrink-0 text-right tabular-nums text-foreground/75">{item.lead}</span>}
            <span className={cn('min-w-0 truncate', item.checked && item.detail && 'font-medium')}>{item.label}</span>
            {item.detail && <span className="ml-auto shrink-0 pl-6 tabular-nums text-foreground/75">{item.detail}</span>}
          </button>
        )
      })}
      </div>
    </PopoverBlock>
  )
}
