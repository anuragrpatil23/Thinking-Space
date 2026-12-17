import type { ComponentType, ReactNode } from 'react'
import { cn } from '@/lib/utils'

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


export const WORKSPACE_PANEL_CLASS_BLOCK = 'rounded-xl bg-card shadow-hairline'

export function WorkspacePanelBlock({ children, className, id }: { children: ReactNode; className?: string; id?: string }) {
  return <div id={id} className={cn(WORKSPACE_PANEL_CLASS_BLOCK, className)}>{children}</div>
}

export function WorkspaceSectionLabelBlock({ children, trailing, className }: { children: ReactNode; trailing?: ReactNode; className?: string }) {
  return (
    <div className={cn('mx-1 mb-1.5 flex min-h-[24px] flex-wrap items-center justify-between gap-2', className)}>
      <p className="text-caption font-semibold uppercase tracking-[0.02em] text-muted-foreground">{children}</p>
      {trailing}
    </div>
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
        size !== 'sm' && 'rounded-lg',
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
              'inline-flex items-center justify-center gap-1 rounded-[5px] transition-colors disabled:cursor-not-allowed disabled:opacity-50',
              size === 'sm' ? 'px-2.5 py-0.5 text-xs' : size === 'md' ? 'h-8 rounded-md px-3 text-body' : 'h-10 rounded-md px-4 text-title',
              // A soft ring for the keyboard only; a click shouldn't leave an outline.
              'outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40',
              value === option.value
                ? 'bg-white text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.12)] dark:bg-zinc-600 dark:text-white'
                : 'text-muted-foreground hover:text-foreground dark:hover:text-white',
            )}
          >
            {Icon && <Icon className="h-3.5 w-3.5" />}
            {option.label}{option.count !== undefined && <span className={cn('ml-1 tabular-nums', option.countTone === 'warn' ? 'rounded-full bg-warning/20 px-1.5 text-micro font-medium text-warning' : 'opacity-60')}>{option.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

export function WorkspaceFactRowBlock({ label, value, sub, tone, divided }: {
  label: ReactNode
  value: ReactNode
  sub?: ReactNode
  tone?: 'up' | 'down' | null
  /** Starts a new group: a hairline above it. */
  divided?: boolean
}) {
  return (
    <div className={cn('flex items-baseline justify-between gap-4 py-2 tabular-nums', divided && 'mt-2 border-t border-border/80')}>
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right">
        <span className={cn('font-medium', tone === 'up' && 'text-success', tone === 'down' && 'text-destructive')}>{value}</span>
        {sub && <span className="block text-xs text-muted-foreground">{sub}</span>}
      </span>
    </div>
  )
}
