// The one chip that is pressed: a filter that is on or off, a chip that opens a menu, a thing that
// can be taken away. What only says something is ChipBadgeBlock. One choice out of a few that are
// always all shown is WorkspaceSegmentedBlock, and an icon alone is IconButtonBlock.

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Check, ChevronDown, X, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { FOCUS_RING_CLASS_BLOCK } from './selectedStyleBlock'

const SIZE = {
  sm: { box: 'h-6 text-label', plain: 'px-2.5', room: 'px-[18px]', marked: 'pl-2 pr-2.5', words: 'pl-2.5', remove: 'w-6' },
  md: { box: 'h-7 text-label', plain: 'px-3', room: 'px-5', marked: 'pl-2.5 pr-3', words: 'pl-3', remove: 'w-7' },
}

const MOTION = 'transition-[color,background-color,box-shadow,transform] duration-100 ease-out motion-reduce:transition-none'
// A pale fill (themes/tones.css) and a bordered button's edge, so that it shows it can be pressed.
const OFF = 'ltm-rest text-foreground shadow-press-edge enabled:active:shadow-press-edge-down'
// No fill and no edge: a wash of the text colour answers the pointer, and stays while its menu is open.
const CLEAR = 'bg-transparent text-foreground enabled:hover:bg-foreground/[0.06] aria-expanded:bg-foreground/[0.06] enabled:active:bg-foreground/[0.1]'
// The accent the person chose, and its own hover and press (themes/selection.css).
const ON = 'ltm-on'
// One half of a chip with a cross: a wash of its own, so it works on a tag's colour too.
const PART_PRESS = 'enabled:hover:bg-foreground/[0.07] enabled:active:bg-foreground/[0.14]'
// As a disabled button: no fill, faint words, a faint edge. It still takes the pointer, so a title can say why.
const DISABLED = 'disabled:bg-transparent disabled:text-muted-foreground/70 disabled:shadow-press-off'

export interface ChipBlockProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  children: ReactNode
  /** A filter: on or off. Left out, the chip is not a toggle (it opens a menu, or can only be removed). */
  on?: boolean
  /** No edge and no fill, for a chip that opens a menu to pick from (`menu`). An edge says that a press does something. */
  clear?: boolean
  /** `md` (28px) beside buttons and fields; `sm` (24px) in a dense row. */
  size?: 'sm' | 'md'
  /** Before the words. While the chip is on, the check takes its place. */
  icon?: LucideIcon
  /** How many it would show, after the words. */
  count?: number
  /** Shows a chevron: it opens a menu. */
  menu?: boolean
  /** Shows a cross that takes the thing away, a button of its own. */
  onRemove?: () => void
  /** What the cross says to a screen reader, such as "Remove garden". */
  removeLabel?: string
}

export const ChipBlock = forwardRef<HTMLButtonElement, ChipBlockProps>(function ChipBlock({
  children, on, clear = false, size = 'md', icon, count, menu = false, onRemove, removeLabel, className, style, disabled, type = 'button', ...button
}, ref) {
  const box = SIZE[size]
  const Mark = on ? Check : icon
  // A filter without an icon keeps the check's room while it is off, so its neighbours never move.
  const padding = Mark ? box.marked : on === false ? box.room : box.plain
  const words = (
    <>
      {Mark && <Mark aria-hidden className="h-3.5 w-3.5 shrink-0" strokeWidth={on ? 2.4 : 2} />}
      <span className="min-w-0 truncate">{children}</span>
      {count !== undefined && <span className="shrink-0 font-normal tabular-nums">{count.toLocaleString()}</span>}
      {menu && <ChevronDown aria-hidden className="-mr-0.5 h-3.5 w-3.5 shrink-0 opacity-70" />}
    </>
  )
  const shape = cn('inline-flex max-w-full shrink-0 items-center whitespace-nowrap rounded-press font-medium', box.box)

  if (!onRemove) {
    return (
      <button
        ref={ref}
        type={type}
        aria-pressed={on}
        disabled={disabled}
        style={style}
        className={cn('ltm-touch-reach justify-center gap-1 enabled:active:scale-[0.97] motion-reduce:enabled:active:scale-100', shape, padding, MOTION, FOCUS_RING_CLASS_BLOCK, on ? ON : clear ? CLEAR : OFF, DISABLED, className)}
        {...button}
      >
        {words}
      </button>
    )
  }

  // Two things to press, so two buttons side by side in one shape; the words are a button only when they do something.
  const inner = cn('flex h-full min-w-0 items-center gap-1 rounded-press pr-1.5', box.words)
  return (
    <span className={cn(shape, disabled ? 'text-muted-foreground/70 shadow-press-off' : on ? ON : clear ? CLEAR : OFF, className)} style={style}>
      {button.onClick
        ? <button ref={ref} type={type} aria-pressed={on} disabled={disabled} className={cn('ltm-touch-reach', inner, MOTION, FOCUS_RING_CLASS_BLOCK, PART_PRESS)} {...button}>{words}</button>
        : <span className={inner}>{words}</span>}
      <button
        type="button"
        aria-label={removeLabel ?? (typeof children === 'string' ? `Remove ${children}` : 'Remove')}
        disabled={disabled}
        onClick={onRemove}
        className={cn('ltm-touch-reach flex h-full shrink-0 items-center justify-center rounded-press [@media(pointer:coarse)]:w-11', box.remove, MOTION, FOCUS_RING_CLASS_BLOCK, PART_PRESS)}
      >
        <X aria-hidden className="h-3.5 w-3.5 opacity-80" />
      </button>
    </span>
  )
})
