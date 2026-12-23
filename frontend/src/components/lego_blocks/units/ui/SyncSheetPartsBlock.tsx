// The pieces a sync panel is made of, shared by F9's (F9SyncLineBlock) and sfresearch's
// (SiResearchSyncLineBlock): a sidebar's last line that says in a few words how fresh things
// are, with one button, and a sheet that opens above it. Lifted out of F9's panel on
// 2026-12-10 so the two look and behave alike.
import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { useState, type ReactNode } from 'react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import { SpinnerBlock } from '@/components/lego_blocks/units/ui/SpinnerBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { cn } from '@/lib/utils'

/** "5:12 PM" today, "Mon 5:12 PM" this week, else "Nov 3" */
export function syncWhenBlock(iso: string): string {
  const d = new Date(iso)
  const now = new Date()
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString(appLocaleBlock(), { hour: 'numeric', minute: '2-digit' })
  if (now.getTime() - d.getTime() < 6 * 86_400_000) return d.toLocaleString(appLocaleBlock(), { weekday: 'short', hour: 'numeric', minute: '2-digit' })
  return d.toLocaleDateString(appLocaleBlock(), { month: 'short', day: 'numeric' })
}

export const SYNC_INK = 'text-tone-blue'
// Blue while usable; grey when not, in both themes (dark: alone would win over disabled:)
export const SYNC_ACTION = cn(SYNC_INK, 'rounded-md hover:bg-info-vivid/10 disabled:text-muted-foreground/70 disabled:hover:bg-transparent focus:outline-none focus-visible:ring-1 focus-visible:ring-info-vivid/50')

export type SyncToneBlock = 'busy' | 'bad' | 'due' | 'good' | 'idle'
export const SYNC_TONE_DOT: Record<SyncToneBlock, string> = {
  busy: 'bg-tone-blue animate-pulse motion-reduce:animate-none',
  bad: 'bg-destructive-vivid',
  due: 'bg-warning-vivid',
  good: 'bg-success-vivid',
  idle: 'bg-muted-foreground/40',
}

/** The sheet: a dialog above the line it opened from, closed by Escape or a click outside. */
export function SyncSheetFrameBlock({ anchor, label, onClose, className, children }: {
  /** The line it opened from. */
  anchor: Element
  label: string
  onClose: () => void
  className?: string
  children: ReactNode
}) {
  return (
    <PopoverBlock
      anchor={anchor}
      onClose={onClose}
      label={label}
      side="top"
      gap={6}
      width={940}
      maxHeight={() => Math.min(760, window.innerHeight * 0.82)}
      scroll={false}
      className={cn('min-h-[min(380px,60vh)] rounded-2xl border border-black/[0.06] !bg-card !shadow-modal dark:border-white/10', className)}
    >
      {children}
    </PopoverBlock>
  )
}

const TurningRefresh = () => <SpinnerBlock icon={APP_ICONS.refresh} />

/**
 * The sidebar's last line: a dot and a few words that open the sheet, and one button.
 * `sheet` is rendered above the line while open, given where the line is and how to close.
 */
export function SyncLineBlock({ tone, text, title, share, action, open, onOpenChange, sheet }: {
  tone: SyncToneBlock
  text: string
  title: string
  /** 0..1 along the line's top edge while something runs; null hides it. */
  share: number | null
  action: { label: string; title: string; disabled: boolean; spinning: boolean; onClick: () => void }
  open: boolean
  onOpenChange: (open: boolean) => void
  sheet: (anchor: Element, close: () => void) => ReactNode
}) {
  const [line, setLine] = useState<HTMLDivElement | null>(null)
  return (
    <div ref={setLine} className="relative flex items-center gap-1 border-t border-border/60 px-2 py-1.5 text-caption">
      {share !== null && (
        <div className="absolute inset-x-0 top-[-1px] h-px">
          <div className="h-full bg-tone-blue transition-[width] duration-300" style={{ width: `${Math.round(share * 100)}%` }} />
        </div>
      )}
      <button
        type="button"
        onClick={() => onOpenChange(!open)}
        aria-expanded={open}
        title={title}
        className="ltm-touch-reach flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-muted-foreground hover:bg-muted-foreground/10 focus:outline-none focus-visible:ring-1 focus-visible:ring-info-vivid/50"
      >
        <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', SYNC_TONE_DOT[tone])} />
        <span className="truncate">{text}</span>
      </button>
      {/* An icon: with its edge the word left no room for how fresh things are. */}
      <IconButtonBlock size="sm" icon={action.spinning ? TurningRefresh : APP_ICONS.refresh} label={`${action.label}: ${action.title}`} disabled={action.disabled} onClick={action.onClick} />
      {open && line && sheet(line, () => onOpenChange(false))}
    </div>
  )
}
