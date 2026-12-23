import { useRef, useState, type ComponentType, type ReactNode } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import ContextMenuBlock, { type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { cn } from '@/lib/utils'

interface OverflowMenuButtonBlockProps {
  entries: ContextMenuEntryBlock[]
  title?: string
  className?: string
  /** The trigger's glyph; three dots by default. */
  icon?: ComponentType<{ className?: string }>
  /** Words (or a title) as the trigger instead of the glyph */
  label?: ReactNode
  /** Where the menu hangs from the trigger: its right edge (default) or its left */
  align?: 'left' | 'right'
  /** Something the menu sets is on (a filter): the trigger is drawn on */
  on?: boolean
}

/**
 * Three-dot overflow button that opens a ContextMenuBlock anchored below it,
 * right-aligned to the button. Shares the entry shape and visual style of the
 * explorer right-click menu. While one of its entries is being done (`busy`) the button is held with a spinner.
 */
export default function OverflowMenuButtonBlock({
  entries,
  title = 'More actions',
  className,
  icon: Icon = APP_ICONS.more,
  label,
  align = 'right',
  on = false,
}: OverflowMenuButtonBlockProps) {
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  const [open, setOpen] = useState(false)
  const busy = entries.some(entry => 'busy' in entry && entry.busy)

  const trigger = {
    ref: buttonRef,
    type: 'button' as const,
    title,
    'aria-label': title,
    'aria-haspopup': 'menu' as const,
    'aria-expanded': open,
    onClick: () => setOpen((was) => !was),
  }

  return (
    <>
      {label === undefined
        ? <Button {...trigger} square busy={busy} on={on || undefined} className={cn(open && !on && 'bg-muted text-foreground', className)}><Icon /></Button>
        : <button {...trigger} className={className}>{label}</button>}
      {open && (
        <ContextMenuBlock
          entries={entries}
          position={buttonRef}
          align={align === 'left' ? 'start' : 'end'}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}
