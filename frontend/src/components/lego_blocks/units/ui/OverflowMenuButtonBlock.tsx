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
  // ContextMenuBlock closes itself on any outside pointerdown — including one
  // on this button — so without suppression the follow-up click would reopen
  // the menu immediately, making the button impossible to toggle closed.
  const suppressReopenRef = useRef(false)
  const [menuPosition, setMenuPosition] = useState<{ x: number; y: number } | null>(null)

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        title={title}
        aria-label={title}
        aria-haspopup="menu"
        aria-expanded={menuPosition !== null}
        onPointerDown={() => { suppressReopenRef.current = menuPosition !== null }}
        onClick={() => {
          if (suppressReopenRef.current) {
            suppressReopenRef.current = false
            return
          }
          const rect = buttonRef.current?.getBoundingClientRect()
          if (!rect) return
          setMenuPosition({ x: align === 'left' ? Math.max(8, rect.left) : Math.max(8, rect.right - 228), y: rect.bottom + 6 })
        }}
        className={cn(
          label === undefined && 'rounded-control p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:bg-border/70',
          label === undefined && menuPosition !== null && 'bg-muted text-foreground',
          on && '!bg-control-on !text-white',
          className,
        )}
      >
        {label ?? <Icon className="h-4 w-4" />}
      </button>
      {menuPosition && (
        <ContextMenuBlock
          entries={entries}
          position={menuPosition}
          onClose={() => setMenuPosition(null)}
        />
      )}
    </>
  )
}
