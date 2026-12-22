import { useEffect, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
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

export type ContextMenuEntryBlock = ContextMenuItemBlock | ContextMenuSeparatorBlock

interface ContextMenuBlockProps {
  entries: ContextMenuEntryBlock[]
  position: { x: number; y: number }
  onClose: () => void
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
    const separator = 'kind' in entry && entry.kind === 'separator'
    if (!separator && (entry as ContextMenuItemBlock).disabled) continue
    if (separator && (kept.length === 0 || ('kind' in kept[kept.length - 1]))) continue
    kept.push(entry)
  }
  while (kept.length > 0 && 'kind' in kept[kept.length - 1]) kept.pop()
  return kept
}

export default function ContextMenuBlock({ entries: givenEntries, position, onClose }: ContextMenuBlockProps) {
  const phone = typeof document !== 'undefined' && document.documentElement.getAttribute('data-ltm-ios-phone') === 'true'
  const entries = entriesForThisDeviceBlock(givenEntries, phone)
  const menuRef = useRef<HTMLDivElement | null>(null)
  // Its place hidden behind another (a key switched places): closed, as a click elsewhere would.
  const shown = useRouteActivityBlock()
  useEffect(() => { if (!shown) onClose() }, [shown, onClose])

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (!(event.target instanceof Node)) { onClose(); return }
      if (!menuRef.current?.contains(event.target)) onClose()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    /* The page moving under the menu leaves it pointing at nothing. A long
       menu scrolling its own list is not that. */
    const onScroll = (event: Event) => {
      if (event.target instanceof Node && menuRef.current?.contains(event.target)) return
      onClose()
    }

    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [onClose])

  /* A long list opens at the row that is ticked, not at its top; and a menu
     wider than the estimate below is brought back inside the window. */
  useLayoutEffect(() => {
    const menu = menuRef.current
    if (!menu) return
    const overflow = menu.getBoundingClientRect().right - (window.innerWidth - 8)
    if (overflow > 0) menu.style.left = `${Math.max(8, menu.offsetLeft - overflow)}px`
    const current = menu.querySelector<HTMLElement>('[data-checked]')
    if (current && menu.scrollHeight > menu.clientHeight) {
      menu.scrollTop = current.offsetTop - (menu.clientHeight - current.offsetHeight) / 2
    }
  }, [position.x, position.y])

  const hasChecks = entries.some((entry) => 'checked' in entry && entry.checked !== undefined)
  const hasLeads = entries.some((entry) => 'lead' in entry && entry.lead !== undefined)
  const menuWidth = 228
  const itemCount = entries.filter((e) => !('kind' in e)).length
  const sepCount = entries.filter((e) => 'kind' in e && e.kind === 'separator').length
  /* A long list is capped at 70vh below and scrolls. */
  const estimatedHeight = Math.min(itemCount * (phone ? 44 : 28) + sepCount * 9 + 10, window.innerHeight * 0.7)
  const maxX = Math.max(8, window.innerWidth - menuWidth - 8)
  const maxY = Math.max(8, window.innerHeight - estimatedHeight - 8)
  const style = {
    left: `${Math.min(position.x, maxX)}px`,
    top: `${Math.min(position.y, maxY)}px`,
  }

  // Portalled to the body, always. `position: fixed` resolves against the
  // nearest CSS-transformed ancestor rather than the viewport, and this menu is
  // opened from panels that can sit on the canvas surface — which is both
  // transformed and scaled. Rendered in place, the menu takes viewport
  // coordinates and lands somewhere else entirely. The portal is what makes the
  // coordinates mean what they say.
  return createPortal(
    <div
      ref={menuRef}
      className="ltm-popover context-menu-surface fixed z-[90] max-h-[70vh] min-w-[220px] max-w-[min(30rem,calc(100vw-16px))] overflow-y-auto overscroll-contain rounded-control p-[5px]"
      style={style}
      role="menu"
    >
      {entries.map((entry) => {
        if ('kind' in entry && entry.kind === 'separator') {
          return <div key={entry.key} className="context-menu-divider my-1 border-t border-border/70" />
        }
        const item = entry as ContextMenuItemBlock
        return (
          <button
            key={item.key}
            type="button"
            className={cn(
              'context-menu-item flex w-full appearance-none items-center rounded-[5px] px-2.5 py-[5px] text-left text-xs leading-4 select-none outline-none',
              item.disabled && 'cursor-not-allowed opacity-40',
              !item.disabled && !item.destructive && 'text-foreground',
              !item.disabled && item.destructive && 'text-destructive',
            )}
            onClick={() => { item.onClick(); onClose() }}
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
    </div>,
    document.body,
  )
}
