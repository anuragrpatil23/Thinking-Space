import type { ComponentType, HTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { HeadingBlock } from '@/components/lego_blocks/units/ui/HeadingBlock'
import { FOCUS_RING_CLASS_BLOCK, SELECTED_CLASS_BLOCK, SELECTED_ITEM_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'

// The visual parts every workspace tab is built from, macOS-native in feel:
// white grouped panels on a soft grey ground, small grey section labels,
// segmented controls, and label/value rows. F9 was built from these first;
// they are general, and personal tabs use the same ones (through the kit), so
// every tab reads as part of one app.

// Recharts paints its tooltip white inline; this one follows the theme instead.
export const WORKSPACE_CHART_TOOLTIP_STYLE_BLOCK = {
  fontSize: 12,
  borderRadius: 8,
  border: 'none',
  backgroundColor: 'hsl(var(--card))',
  color: 'hsl(var(--foreground))',
  boxShadow: '0 0 0 0.5px hsl(var(--border)), 0 4px 12px rgba(0,0,0,0.12)',
}
export const WORKSPACE_CHART_TOOLTIP_LABEL_STYLE_BLOCK = { color: 'hsl(var(--muted-foreground))' }


export const WORKSPACE_PANEL_CLASS_BLOCK = 'rounded-panel bg-card shadow-hairline'

/** The card's look with its states, for a piece that must draw its own element (a dragged `article`, a card with
 *  buttons in it). Everything else is a WorkspacePanelBlock.
 *  Over: a firmer edge. Pressed: a step darker and a hair smaller. Picked: a pale wash and a thin edge in the
 *  accent, told from the keyboard's solid ring, which stands off the card. Dragged: the place it left, faded. */
export function panelClassBlock({ press = false, picked = false, dragged = false }: { press?: boolean; picked?: boolean; dragged?: boolean } = {}): string {
  return cn(
    WORKSPACE_PANEL_CLASS_BLOCK,
    press && [
      'transition-[box-shadow,background-color,transform] duration-150 active:scale-[0.99] motion-reduce:active:scale-100',
      !picked && 'hover:shadow-card-over active:bg-muted',
      FOCUS_RING_CLASS_BLOCK,
      'focus-visible:ring-offset-2 focus-visible:ring-offset-background',
    ],
    picked && SELECTED_ITEM_CLASS_BLOCK,
    dragged && 'opacity-40',
  )
}

/** The one card. With `onClick` the whole card is a button; `quiet` is a box inside a card (a note, a preview):
 *  a pale fill, the smaller corner and no edge, so that no card lies in a card. */
export function WorkspacePanelBlock({ children, className, onClick, picked = false, dragged = false, quiet = false, ...rest }: {
  children: ReactNode
  onClick?: () => void
  /** The one of several that is open or chosen. */
  picked?: boolean
  /** Being dragged: this is the place it left. */
  dragged?: boolean
  quiet?: boolean
} & Omit<HTMLAttributes<HTMLElement>, 'onClick' | 'children'>) {
  const look = quiet ? 'rounded-control bg-muted/60' : panelClassBlock({ press: Boolean(onClick), picked, dragged })
  if (onClick) {
    return <button type="button" aria-current={picked || undefined} {...rest} onClick={onClick} className={cn('block w-full text-left', look, className)}>{children}</button>
  }
  return <div aria-current={picked || undefined} {...rest} className={cn(look, className)}>{children}</div>
}

/** HeadingBlock under its older name, without the space above. New code uses HeadingBlock. */
export function WorkspaceSectionLabelBlock({ children, trailing, large = false, className }: { children: ReactNode; trailing?: ReactNode; large?: boolean; className?: string }) {
  return <HeadingBlock level={large ? 'section' : 'group'} trailing={trailing} className={cn('mt-0', className)}>{children}</HeadingBlock>
}

/** A label that turns semibold when selected, kept at its semibold width so nothing beside it moves.
 *  `truncate` where the label can be longer than its place. */
export function KeepWidthBlock({ children, truncate = false }: { children: string; truncate?: boolean }) {
  return (
    <span data-text={children} className={cn('inline-grid after:invisible after:h-0 after:overflow-hidden after:font-semibold after:content-[attr(data-text)]', truncate && 'min-w-0 grid-cols-[minmax(0,auto)]')}>
      {truncate ? <span className="truncate">{children}</span> : children}
    </span>
  )
}

export interface WorkspaceSegmentedOptionBlock<T extends string> {
  value: T
  label: string
  count?: number
  /** `warn` draws the count as an amber mark: something here needs a look. */
  countTone?: 'warn'
  icon?: ComponentType<{ className?: string }>
  /** Tooltip; the label when left out. */
  title?: string
}

const PHONE_SEGMENT_CLASS_BLOCK = '[html[data-ltm-ios-phone=true]_&]:h-8 [html[data-ltm-ios-phone=true]_&]:px-3 [html[data-ltm-ios-phone=true]_&]:text-body'

/** The one segmented control: a value switch for two to five choices that
 *  are always visible. `sm` is the toolbar size; `md` and `lg` are the same
 *  control at form-row and touch scale. */
export function WorkspaceSegmentedBlock<T extends string>({ options, value, onChange, ariaLabel, size = 'sm', equalWidths = false, disabled = false, className }: {
  options: Array<WorkspaceSegmentedOptionBlock<T>>
  value: T
  onChange: (value: T) => void
  ariaLabel: string
  size?: 'sm' | 'md' | 'lg'
  /** Every choice as wide as the widest, so the raised one keeps its size as it moves. */
  equalWidths?: boolean
  disabled?: boolean
  className?: string
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex shrink-0 gap-0.5 rounded-[7px] bg-border/70 p-0.5',
        size !== 'sm' && 'rounded-control',
        equalWidths && 'inline-grid auto-cols-fr grid-flow-col',
        className,
      )}
    >
      {options.map(option => {
        const Icon = option.icon
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            title={option.title ?? option.label}
            className={cn(
              'ltm-touch-reach inline-flex items-center justify-center gap-1 rounded-[5px] transition-colors disabled:cursor-not-allowed disabled:opacity-50',
              size === 'sm' ? 'px-2.5 py-0.5 text-label leading-4' : size === 'md' ? 'h-8 rounded-sm px-3 text-body' : 'h-10 rounded-sm px-4 text-title',
              // On the iPhone the toolbar size is a touch control: as tall as iOS's own segmented control (32pt).
              size === 'sm' && PHONE_SEGMENT_CLASS_BLOCK,
              FOCUS_RING_CLASS_BLOCK,
              value === option.value
                ? SELECTED_CLASS_BLOCK
                : 'text-muted-foreground hover:text-foreground active:bg-foreground/[0.06]',
            )}
          >
            {Icon && <Icon className="h-3.5 w-3.5" />}
            <KeepWidthBlock>{option.label}</KeepWidthBlock>{option.count !== undefined && <span className={cn('ml-1 tabular-nums', option.countTone === 'warn' ? 'rounded-full bg-warning-vivid/20 px-1.5 text-micro font-medium text-warning-strong' : 'opacity-60')}>{option.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

export function WorkspaceFactRowBlock({ label, value, sub, tone, divided, dense }: {
  label: ReactNode
  value: ReactNode
  sub?: ReactNode
  tone?: 'up' | 'down' | null
  /** Starts a new group: a hairline above it. */
  divided?: boolean
  /** Closer rows in plain weight, for a small window of facts. */
  dense?: boolean
}) {
  return (
    <div className={cn('flex items-baseline justify-between gap-4 tabular-nums', dense ? 'py-0.5' : 'py-2', divided && 'mt-2 border-t border-border/80')}>
      <span className={cn('text-muted-foreground', dense && 'shrink-0')}>{label}</span>
      <span className={cn('text-right', dense && 'min-w-0 break-words')}>
        <span className={cn(!dense && 'font-medium', tone === 'up' && 'text-success', tone === 'down' && 'text-destructive')}>{value}</span>
        {sub && <span className="block text-label leading-4 text-muted-foreground">{sub}</span>}
      </span>
    </div>
  )
}
