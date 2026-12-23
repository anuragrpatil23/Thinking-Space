import { useRef, useState, type ComponentType, type ReactNode } from 'react'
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
  /** Something the menu sets is on (a filter): the trigger shows it filled */
  on?: boolean
}

/**
 * Three-dot overflow button that opens a ContextMenuBlock anchored below it,
 * right-aligned to the button. Shares the entry shape and visual style of the
 * explorer right-click menu.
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

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        title={title}
        aria-label={title}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
        className={cn(
          label === undefined && 'ltm-touch-target inline-flex items-center justify-center rounded-control p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:bg-border/70',
          label === undefined && open && 'bg-muted text-foreground',
          on && '!bg-control-on !text-white',
          className,
        )}
      >
        {label ?? <Icon className="h-4 w-4" />}
      </button>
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
