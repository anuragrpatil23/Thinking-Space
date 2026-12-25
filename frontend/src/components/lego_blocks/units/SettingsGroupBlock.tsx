import type { ReactNode } from 'react'
import { Monitor, Smartphone } from 'lucide-react'
import { cn } from '@/lib/utils'
import { usePageBarHeadingBlock } from '@/components/lego_blocks/hooks/units/usePageBarHeadingBlock'
import { thisDeviceLabelBlock } from '@/services/lego_blocks/units/thisDeviceLabelBlock'
import { fieldClassBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'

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
export const SETTINGS_PANE_WIDTH_BLOCK = 'mx-auto w-full max-w-[640px]'

export function SettingsSectionHeaderBlock({
  title,
  description,
  scope,
}: {
  title: string
  description?: ReactNode
  /** For a page that is all this device's: said here once, and by none of its groups. */
  scope?: SettingsScopeBlock
}) {
  const inBar = usePageBarHeadingBlock<HTMLHeadingElement>('title')
  return (
    <header className={cn(SETTINGS_PANE_WIDTH_BLOCK, 'pb-1')}>
      <div className="flex items-baseline gap-3">
        <h1 ref={inBar} className="text-page font-bold leading-tight tracking-tight text-foreground">{title}</h1>
        {scope && <SettingsScopeMarkBlock scope={scope} />}
      </div>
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

/**
 * The quiet mark beside a heading, for what stays on this device. Having a choice on every
 * device is the normal case, so `everywhere` says nothing. A phone's screen has no room for it.
 */
export function SettingsScopeMarkBlock({ scope }: { scope: SettingsScopeBlock }) {
  if (scope === 'everywhere') return null
  const device = thisDeviceLabelBlock()
  const Icon = /iPhone|iPad/.test(device) ? Smartphone : Monitor
  return (
    <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-label text-muted-foreground max-sm:hidden" title="Your other devices keep their own choice.">
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {/* Its baseline is the mark's, so the heading beside it and these words stand on one line. */}
      <span className="self-baseline">{device} only</span>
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
  const inBar = usePageBarHeadingBlock<HTMLHeadingElement>('section')
  return (
    <section className={cn(SETTINGS_PANE_WIDTH_BLOCK, className)} data-settings-heading={heading}>
      {(heading || scope === 'device') && (
        <div className={cn('mb-1.5 flex items-baseline gap-3', !heading && 'max-sm:hidden')}>
          {heading && <h2 ref={inBar} className="text-body font-semibold text-foreground">{heading}</h2>}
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
  leading,
  find,
  as = 'div',
  htmlFor,
  stacked = false,
  inline = false,
  className,
}: {
  label?: ReactNode
  description?: ReactNode
  control?: ReactNode
  children?: ReactNode
  as?: 'div' | 'label'
  htmlFor?: string
  stacked?: boolean
  /** A small control (a menu, a stepper, one short button) stays beside its label on the phone too. */
  inline?: boolean
  /** The words Settings' search looks for, when the label is not fixed text (a folder's own name). */
  find?: string
  /** A colour dot, an icon or a service's mark before the label. */
  leading?: ReactNode
  className?: string
}) {
  const Tag = as
  const stacksOnPhone = !stacked && !inline && as !== 'label' && Boolean(control) && Boolean(description)
  return (
    <Tag
      {...(as === 'label' && htmlFor ? { htmlFor } : {})}
      // How Settings' search finds the row it chose, to scroll to it and light it.
      data-settings-label={find ?? (typeof label === 'string' ? label : undefined)}
      className={cn(
        'flex gap-4 px-3.5 py-3',
        stacked ? 'flex-col' : 'items-center justify-between',
        stacksOnPhone && 'max-sm:flex-col max-sm:items-stretch max-sm:gap-2.5',
        // Larger text: a control that leaves its words less than 10rem goes under them, and never over them.
        !stacked && 'large-text:flex-wrap large-text:gap-y-2',
        className,
      )}
    >
      {leading}
      {(label || description) && (
        // max-w keeps the secondary line at a readable measure as the pane widens,
        // instead of stretching one sentence across the whole row.
        <div className={cn('min-w-0 max-w-[600px] space-y-0.5', !stacked && 'flex-1', !stacked && (stacksOnPhone ? 'sm:large-text:basis-40' : 'large-text:basis-40'))}>
          {label && <div className="text-body font-medium leading-tight text-foreground">{label}</div>}
          {description && (
            <div className="text-label leading-snug text-muted-foreground">{description}</div>
          )}
        </div>
      )}
      {control && (
        <div className={cn('flex shrink-0 items-center gap-2 large-text:max-w-full', stacksOnPhone && 'max-sm:[&>*]:flex-1')}>{control}</div>
      )}
      {children}
    </Tag>
  )
}

/** Shared control sizing so selects/inputs in a row line up across panes. */
export const SETTINGS_CONTROL_CLASS_BLOCK = `${fieldClassBlock('md')} px-2`
