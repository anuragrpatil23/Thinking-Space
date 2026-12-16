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


export const WORKSPACE_PANEL_CLASS_BLOCK = 'rounded-xl bg-white shadow-hairline dark:bg-zinc-900'

export function WorkspacePanelBlock({ children, className, id }: { children: ReactNode; className?: string; id?: string }) {
  return <div id={id} className={cn(WORKSPACE_PANEL_CLASS_BLOCK, className)}>{children}</div>
}

export function WorkspaceSectionLabelBlock({ children, trailing, className }: { children: ReactNode; trailing?: ReactNode; className?: string }) {
  return (
    <div className={cn('mx-1 mb-1.5 flex min-h-[24px] flex-wrap items-center justify-between gap-2', className)}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.02em] text-zinc-500 dark:text-zinc-400">{children}</p>
      {trailing}
    </div>
  )
}

export interface WorkspaceSegmentedOptionBlock<T extends string> {
  value: T
  label: string
  count?: number
  icon?: ComponentType<{ className?: string }>
  /** Tooltip; the label when left out. */
  title?: string
}

/** The one segmented control: a value switch for two to five choices that
 *  are always visible. `sm` is the toolbar size; `md` and `lg` are the same
 *  control at form-row and touch scale. Route-based tabs use SubNavTabsBlock. */
export function WorkspaceSegmentedBlock<T extends string>({ options, value, onChange, ariaLabel, size = 'sm', className }: {
  options: Array<WorkspaceSegmentedOptionBlock<T>>
  value: T
  onChange: (value: T) => void
  ariaLabel: string
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex shrink-0 gap-0.5 rounded-[7px] bg-zinc-200/70 p-0.5 dark:bg-zinc-800',
        size !== 'sm' && 'rounded-lg',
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
            onClick={() => onChange(option.value)}
            title={option.title ?? option.label}
            className={cn(
              'inline-flex items-center justify-center gap-1 rounded-[5px] transition-colors',
              size === 'sm' ? 'px-2.5 py-0.5 text-xs' : size === 'md' ? 'h-8 rounded-md px-3 text-body' : 'h-10 rounded-md px-4 text-title',
              // A soft ring for the keyboard only; a click shouldn't leave an outline.
              'outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40',
              value === option.value
                ? 'bg-white text-zinc-900 shadow-[0_1px_2px_rgba(0,0,0,0.12)] dark:bg-zinc-600 dark:text-white'
                : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white',
            )}
          >
            {Icon && <Icon className="h-3.5 w-3.5" />}
            {option.label}{option.count !== undefined && <span className="ml-1 tabular-nums opacity-60">{option.count}</span>}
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
    <div className={cn('flex items-baseline justify-between gap-4 py-2 tabular-nums', divided && 'mt-2 border-t border-zinc-200/80 dark:border-zinc-800')}>
      <span className="text-zinc-500 dark:text-zinc-400">{label}</span>
      <span className="text-right">
        <span className={cn('font-medium', tone === 'up' && 'text-emerald-600 dark:text-emerald-400', tone === 'down' && 'text-red-600 dark:text-red-400')}>{value}</span>
        {sub && <span className="block text-xs text-zinc-500 dark:text-zinc-400">{sub}</span>}
      </span>
    </div>
  )
}
