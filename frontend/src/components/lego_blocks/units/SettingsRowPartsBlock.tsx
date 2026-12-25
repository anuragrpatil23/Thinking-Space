import { isShortValueBlock } from '@/services/lego_blocks/units/systemTextSizeBlock'
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronDown, ChevronRight, Minus, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { SETTINGS_PANE_WIDTH_BLOCK } from '@/components/lego_blocks/units/SettingsGroupBlock'

// The rows Settings is made of besides the plain one (SettingsRowBlock): a row that opens
// something, a row that adds something, a row that unfolds, a heading inside a list, a
// number with less and more, and the line under a page that says where a related choice is.
// All sit inside a SettingsGroupBlock, except the link.

const ROW_CLASS = 'flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-muted/50 active:bg-muted max-sm:min-h-[52px] largest-text:flex-wrap'

function RowTextBlock({ label, description }: { label: ReactNode; description?: ReactNode }) {
  return (
    <span className="min-w-0 flex-1 space-y-0.5">
      <span className="block truncate text-body font-medium leading-tight text-foreground large-text:whitespace-normal">{label}</span>
      {description && <span className="block text-label leading-snug max-sm:line-clamp-2 sm:truncate text-muted-foreground">{description}</span>}
    </span>
  )
}

/** A thing in a list, or a choice with more to it: the whole row opens it. */
export function SettingsOpenRowBlock({ label, description, leading, value, control, onOpen, find }: {
  label: ReactNode
  description?: ReactNode
  /** A colour dot, an icon or a letter tile. */
  leading?: ReactNode
  /** What it is set to now, before the arrow. */
  value?: ReactNode
  /** A switch beside the row's own click: on or off here, everything else inside. */
  control?: ReactNode
  onOpen: () => void
  /** The words Settings' search looks for, when `label` is not plain text. */
  find?: string
}) {
  const words = find ?? (typeof label === 'string' ? label : undefined)
  const arrow = <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" aria-hidden />
  const body = (
    <>
      {leading}
      <RowTextBlock label={label} description={description} />
      {value !== undefined && <span className={cn('max-w-[45%] shrink-0 truncate text-body text-muted-foreground', !isShortValueBlock(value) && 'largest-text:order-last largest-text:max-w-none largest-text:basis-full')}>{value}</span>}
    </>
  )
  if (!control) return <button type="button" onClick={onOpen} data-settings-label={words} className={ROW_CLASS}>{body}{arrow}</button>
  return (
    <div data-settings-label={words} className="flex items-center gap-3 pr-3.5 transition-colors hover:bg-muted/50">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-3.5 text-left max-sm:min-h-[52px] largest-text:flex-wrap">{body}</button>
      {control}
      {/* The row's button already says and does this; the arrow only shows it. */}
      <button type="button" tabIndex={-1} aria-hidden onClick={onOpen} className="-mr-2 p-2">{arrow}</button>
    </div>
  )
}

/** The last row of a list: adds one to it. */
export function SettingsAddRowBlock({ label, onAdd, disabled }: { label: string; onAdd: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onAdd} disabled={disabled} data-settings-label={label} className={cn(ROW_CLASS, 'gap-2 text-body font-medium text-link disabled:opacity-50')}>
      <Plus className="h-4 w-4 shrink-0" aria-hidden />
      {label}
    </button>
  )
}

/** Rare choices, folded under one row. Search opens the fold (lightSettingsRowBlock). */
export function SettingsFoldRowBlock({ label, description, children, defaultOpen = false }: {
  label: string
  description?: ReactNode
  children: ReactNode
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div>
      <button type="button" aria-expanded={open} data-settings-label={label} data-settings-fold="" onClick={() => setOpen(prev => !prev)} className={ROW_CLASS}>
        <RowTextBlock label={label} description={description} />
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground/60 transition-transform motion-reduce:transition-none', open && 'rotate-180')} aria-hidden />
      </button>
      {/* Kept in the page while folded, so search can find what is in it. */}
      <div hidden={!open} className="divide-y divide-border/60 border-t border-border/60 bg-muted/30 pl-3.5">{children}</div>
    </div>
  )
}

/** The name of a group inside one list: a folder of feeds, a set of sites. */
export function SettingsSubheadingBlock({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center gap-2 px-3.5 pb-1.5 pt-3 text-label font-semibold text-muted-foreground">
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {action}
    </div>
  )
}

/** A number changed by steps: less, the number, more. */
export function SettingsStepperBlock({ value, onChange, min, max, step = 1, unit, label }: {
  value: number
  onChange: (next: number) => void
  min: number
  max: number
  step?: number
  unit?: string
  /** What the number is, for a screen reader: "Text size". */
  label: string
}) {
  const to = (by: number) => onChange(Math.min(max, Math.max(min, Math.round((value + by) / step) * step)))
  return (
    <span className="flex items-center gap-1.5" role="group" aria-label={label}>
      <Button type="button" variant="outline" square onClick={() => to(-step)} disabled={value <= min} aria-label={`${label}: less`}><Minus /></Button>
      <span className="min-w-[4rem] text-center text-body tabular-nums text-foreground" aria-live="polite">{value}{unit ? ` ${unit}` : ''}</span>
      <Button type="button" variant="outline" square onClick={() => to(step)} disabled={value >= max} aria-label={`${label}: more`}><Plus /></Button>
    </span>
  )
}

/** Under a page: where a choice that people look for here is kept. */
export function SettingsPageLinkBlock({ to, children }: { to: string; children: ReactNode }) {
  const navigate = useNavigate()
  return (
    <p className={SETTINGS_PANE_WIDTH_BLOCK}>
      <button type="button" onClick={() => navigate(`/settings?tab=${to}`)} className="ltm-touch-reach rounded-sm text-label text-link hover:underline">{children}</button>
    </p>
  )
}

/** A thing's own colour, before its name. */
export function SettingsDotBlock({ color }: { color: string }) {
  return <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
}
