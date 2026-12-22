import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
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

export type ContextMenuEntryBlock = ContextMenuItemBlock | ContextMenuSeparatorBlock | ContextMenuNoteBlock

const isSeparatorBlock = (entry?: ContextMenuEntryBlock) => Boolean(entry && 'kind' in entry && entry.kind === 'separator')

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
 * On the iPhone a disabled item is something this device cannot do (open in Finder, copy an
 * absolute path), so it is left out, as an iOS menu leaves it out; separators that end up at an
 * edge or next to each other go with it.
 */
export function entriesForThisDeviceBlock(entries: ContextMenuEntryBlock[], phone: boolean): ContextMenuEntryBlock[] {
  if (!phone) return entries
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

/** Up, Down, Home, End, Enter and the first letters of a row, as in a system menu. */
function useMenuKeysBlock(rows: () => HTMLButtonElement[], open: boolean) {
  const typed = useRef({ words: '', at: 0 })
  useEffect(() => {
    if (!open) return
    // Before the page: a menu opened with a click leaves the focus where it was (a note, a list),
    // and an arrow meant for the menu must not move that.
    const onKey = (event: KeyboardEvent) => {
      const list = rows()
      if (list.length === 0 || event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return
      const at = list.indexOf(document.activeElement as HTMLButtonElement)
      let to: HTMLButtonElement | undefined
      if (event.key === 'ArrowDown') to = list[(at + 1) % list.length]
      else if (event.key === 'ArrowUp') to = list[at <= 0 ? list.length - 1 : at - 1]
      else if (event.key === 'Home') to = list[0]
      else if (event.key === 'End') to = list[list.length - 1]
      else if (at >= 0 && event.key.length === 1 && event.key !== ' ') {
        const now = performance.now()
        const words = (now - typed.current.at < 800 ? typed.current.words : '') + event.key.toLowerCase()
        typed.current = { words, at: now }
        to = list.find((row) => row.dataset.label?.toLowerCase().startsWith(words)) ?? list[at]
      }
      if (!to) return
      event.preventDefault()
      event.stopPropagation()
      to.focus()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [rows, open])
}

export default function ContextMenuBlock({ entries: givenEntries, position, align, onClose, maxShare = 0.7 }: ContextMenuBlockProps) {
  const phone = typeof document !== 'undefined' && document.documentElement.getAttribute('data-ltm-ios-phone') === 'true'
  const entries = entriesForThisDeviceBlock(givenEntries, phone)
  const listRef = useRef<HTMLDivElement | null>(null)
  const rows = useCallback(() => [...(listRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])], [])
  // Its place hidden behind another (a key switched places): closed, as a click elsewhere would.
  const shown = useRouteActivityBlock()
  useEffect(() => { if (!shown) onClose() }, [shown, onClose])
  useMenuKeysBlock(rows, shown)

  const atPoint = !('current' in position)
  useEffect(() => {
    if (!atPoint) return
    /* The page moving under the menu leaves it pointing at nothing (one hung on a button follows
       it). A long menu scrolling its own list is not that. */
    const onScroll = (event: Event) => {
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
      <div ref={listRef}>
      {entries.map((entry) => {
        if ('kind' in entry && entry.kind === 'separator') {
          return <div key={entry.key} className="context-menu-divider my-1 border-t border-border/70" />
        }
        if ('kind' in entry && entry.kind === 'note') {
          return <p key={entry.key} title={entry.text} className={cn('context-menu-note truncate px-2.5 pb-1 pt-0.5 text-caption tabular-nums', entry.bad ? 'text-destructive' : 'text-muted-foreground')}>{entry.text}</p>
        }
        const item = entry as ContextMenuItemBlock
        return (
          <button
            key={item.key}
            type="button"
            className={cn(
              'context-menu-item flex w-full appearance-none items-center rounded-[5px] px-2.5 py-1 text-left text-xs leading-4 select-none outline-none',
              item.disabled && 'cursor-not-allowed opacity-40',
              !item.disabled && !item.destructive && 'text-foreground',
              !item.disabled && item.destructive && 'text-destructive',
            )}
            onClick={() => { item.onClick(); onClose() }}
            data-label={item.label}
            onMouseDown={(e) => { if (!item.disabled) e.preventDefault() }}
            disabled={item.disabled}
            role="menuitem"
            data-checked={item.checked || undefined}
          >
            {hasChecks && (
              <span className="mr-1.5 w-3 shrink-0 text-center">{item.checked ? '✓' : ''}</span>
            )}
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
