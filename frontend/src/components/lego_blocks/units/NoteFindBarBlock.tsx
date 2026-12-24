// The one find bar for documents — a floating pill: "⌕ mission 1/3 │ ↑ ↓ ×".
// Shown for ⌘F in a note, for a note opened from a vault search (pre-filled
// with the search words), and for HTML pages (over the webview's own find).
// The words are an inline field: type to find something else in this note.
// Enter = next, Shift+Enter = previous, Esc = close. Purely presentational;
// whoever owns the matches passes them in.

import { useEffect, useRef } from 'react'
import { ChevronDown, ChevronUp, X } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { cn } from '@/lib/utils'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'

export interface NoteFindBarBlockProps {
  value: string
  onChange: (value: string) => void
  /** Null while a search is still running. */
  count: number | null
  /** Index of the match being looked at; -1 when none. */
  current: number
  onStep: (direction: 1 | -1) => void
  onClose: () => void
  /** Focus and select the field whenever this changes (⌘F). 0 = don't. */
  focusKey?: number
  /** What to say when nothing matched. */
  emptyLabel?: string
  placeholder?: string
  className?: string
}

/** The pill keeps its height for a finger too: the button still takes a touch 44pt tall. */
const FINGER = '[@media(pointer:coarse)]:min-h-8 [@media(pointer:coarse)]:min-w-8'

export default function NoteFindBarBlock({
  value,
  onChange,
  count,
  current,
  onStep,
  onClose,
  focusKey = 0,
  emptyLabel = 'no matches',
  placeholder = 'Find in note',
  className,
}: NoteFindBarBlockProps) {
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (!focusKey) return
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [focusKey])

  const hasQuery = value.trim().length > 0
  const status = !hasQuery ? '' : count === null ? '…' : count === 0 ? emptyLabel : `${current + 1}/${count}`

  return (
    <div
      role="search"
      className={cn(
        'group flex h-9 items-center gap-2 rounded-full border border-border/50 bg-background pl-3 pr-1.5 text-body shadow-lg shadow-black/10 transition-shadow',
        'focus-within:border-warning-vivid/40 focus-within:ring-2 focus-within:ring-warning-vivid/15',
        className,
      )}
    >
      <APP_ICONS.search aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-warning-vivid/80" />
      <InputBlock bare
        ref={inputRef}
        type="text"
        value={value}
        onChange={event => onChange(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter') {
            event.preventDefault()
            onStep(event.shiftKey ? -1 : 1)
          } else if (event.key === 'Escape') {
            event.preventDefault()
            onClose()
          }
        }}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-40 min-w-0 bg-transparent font-medium"
      />
      {/* Fixed slot: the bar keeps one size whatever is typed or counted. */}
      <span aria-hidden="true" className="w-[4.5rem] shrink-0 truncate text-right text-label leading-4 tabular-nums text-muted-foreground">
        {status}
      </span>
      {/* "1/3" is read as a third. */}
      <span role="status" className="sr-only">{!hasQuery || count === null ? '' : count === 0 ? emptyLabel : current < 0 ? `${count} found` : `${current + 1} of ${count}`}</span>
      <span aria-hidden="true" className="h-4 w-px shrink-0 bg-border/70" />
      <span className="flex items-center">
        <IconButtonBlock size="sm" className={FINGER} icon={ChevronUp} label="Previous match" title="Previous (Shift+Enter, ⇧⌘G)" disabled={!count || count < 2} onClick={() => onStep(-1)} />
        <IconButtonBlock size="sm" className={FINGER} icon={ChevronDown} label="Next match" title="Next (Enter, ⌘G)" disabled={!count || count < 2} onClick={() => onStep(1)} />
        <IconButtonBlock size="sm" className={FINGER} icon={X} label="Close find" title="Close (Esc)" onClick={onClose} />
      </span>
    </div>
  )
}
