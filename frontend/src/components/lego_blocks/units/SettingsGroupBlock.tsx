import type { ReactNode } from 'react'
import { Cloud, Monitor, Smartphone } from 'lucide-react'
import { cn } from '@/lib/utils'
import { thisDeviceLabelBlock } from '@/services/lego_blocks/units/thisDeviceLabelBlock'

// Settings chrome primitives — the grouped inset list that macOS System
// Settings and iOS Settings use: a small-caps group label OUTSIDE a single
// hairline-divided container, one row per setting, control right-aligned on
// the same line as its label.
//
// Why not nested cards: the old panes wrapped a bordered Card around a section
// that wrapped every row in another border, so the page read as a stack of
// boxes and each control drifted a full pane-width away from the label it
// belonged to. One container per group, dividers instead of borders, and a
// capped text column keep label and control visually paired.

/** Caps the reading column so a label and its control stay related. */
export const SETTINGS_PANE_WIDTH_BLOCK = 'mx-auto w-full max-w-[880px]'

export function SettingsSectionHeaderBlock({
  title,
  description,
}: {
  title: string
  description?: ReactNode
}) {
  return (
    <header className={cn(SETTINGS_PANE_WIDTH_BLOCK, 'pb-1')}>
      <h1 className="text-heading font-semibold tracking-tight text-foreground">{title}</h1>
      {description && (
        <p className="mt-1 text-body leading-relaxed text-muted-foreground">{description}</p>
      )}
    </header>
  )
}

/**
 * Where a group's choices are kept: `device` (this device only) or `everywhere` (in the
 * vault, so every device has them). A group never mixes the two; split it instead.
 */
export type SettingsScopeBlock = 'device' | 'everywhere'

/** The quiet mark beside a group's heading that says where its choices are kept. */
export function SettingsScopeMarkBlock({ scope }: { scope: SettingsScopeBlock }) {
  const device = thisDeviceLabelBlock()
  const Icon = scope === 'everywhere' ? Cloud : /iPhone|iPad/.test(device) ? Smartphone : Monitor
  const label = scope === 'everywhere' ? 'All your devices' : device
  return (
    <span
      className="ml-auto inline-flex shrink-0 items-center gap-1 text-label text-muted-foreground"
      title={scope === 'everywhere' ? 'Kept in your Thinking Space folder, so every device has it.' : 'Kept on this device only.'}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {label}
    </span>
  )
}

export function SettingsGroupBlock({
  heading,
  description,
  footnote,
  scope,
  children,
  className,
}: {
  heading?: string
  description?: ReactNode
  footnote?: ReactNode
  /** Where its choices are kept; leave it out for a group that only shows or does something. */
  scope?: SettingsScopeBlock
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn(SETTINGS_PANE_WIDTH_BLOCK, className)} data-settings-heading={heading}>
      {(heading || scope) && (
        <div className="mb-1.5 flex items-baseline gap-3">
          {heading && <h2 className="text-body font-semibold text-foreground">{heading}</h2>}
          {scope && <SettingsScopeMarkBlock scope={scope} />}
        </div>
      )}
      {description && (
        <p className="mb-2 text-label leading-relaxed text-muted-foreground">{description}</p>
      )}
      <div className="divide-y divide-border/60 overflow-hidden rounded-panel border border-border/60 bg-card">
        {children}
      </div>
      {footnote && (
        <p className="mt-1.5 text-label leading-relaxed text-muted-foreground">{footnote}</p>
      )}
    </section>
  )
}

/**
 * One setting: label (+ optional secondary line) on the left, control on the
 * right. Pass `as="label"` so the whole row is a hit target for a Switch.
 * `stacked` drops the control onto its own line for wide controls (pickers,
 * rule editors) that cannot share the label's line. On a phone a row that is not a
 * switch (`as="label"`) and has a note stacks by itself: a menu or a set of buttons beside a two-line
 * note left the note a word wide.
 */
export function SettingsRowBlock({
  label,
  description,
  control,
  children,
  as = 'div',
  htmlFor,
  stacked = false,
  className,
}: {
  label?: ReactNode
  description?: ReactNode
  control?: ReactNode
  children?: ReactNode
  as?: 'div' | 'label'
  htmlFor?: string
  stacked?: boolean
  className?: string
}) {
  const Tag = as
  return (
    <Tag
      {...(as === 'label' && htmlFor ? { htmlFor } : {})}
      // How Settings' search finds the row it chose, to scroll to it and light it.
      data-settings-label={typeof label === 'string' ? label : undefined}
      className={cn(
        'flex gap-4 px-3.5 py-3',
        as === 'label' && 'cursor-pointer',
        stacked ? 'flex-col' : 'items-center justify-between',
        !stacked && as !== 'label' && control && description && 'max-sm:flex-col max-sm:items-stretch max-sm:gap-2.5',
        className,
      )}
    >
      {(label || description) && (
        // max-w keeps the secondary line at a readable measure as the pane widens,
        // instead of stretching one sentence across the whole row.
        <div className="min-w-0 max-w-[600px] space-y-0.5">
          {label && <div className="text-body font-medium leading-tight text-foreground">{label}</div>}
          {description && (
            <div className="text-label leading-snug text-muted-foreground">{description}</div>
          )}
        </div>
      )}
      {control && (
        <div className={cn('flex shrink-0 items-center gap-2', as !== 'label' && !stacked && description && 'max-sm:[&>*]:flex-1')}>{control}</div>
      )}
      {children}
    </Tag>
  )
}

/** Shared control sizing so selects/inputs in a row line up across panes. */
export const SETTINGS_CONTROL_CLASS_BLOCK =
  'h-8 rounded-control border border-input bg-background px-2 text-body text-foreground outline-none focus:border-ring'
