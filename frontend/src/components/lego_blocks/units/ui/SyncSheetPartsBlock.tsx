// The pieces a sync panel is made of, shared by F9's (F9SyncLineBlock) and sfresearch's
// (SiResearchSyncLineBlock): a sidebar's last line that says in a few words how fresh things
// are, with one button, and a sheet that opens above it. Lifted out of F9's panel on
// 2026-12-10 so the two look and behave alike.
import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { cn } from '@/lib/utils'

/** "5:12 PM" today, "Mon 5:12 PM" this week, else "Nov 3" */
export function syncWhenBlock(iso: string): string {
  const d = new Date(iso)
  const now = new Date()
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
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
  anchor: DOMRect
  label: string
  onClose: () => void
  className?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose() }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onDown)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('mousedown', onDown) }
  }, [onClose])
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={label}
      className={cn('fixed z-[90] flex max-h-[min(760px,82vh)] min-h-[380px] w-[min(940px,calc(100vw-32px))] flex-col overflow-hidden rounded-2xl border border-black/[0.06] bg-card shadow-modal dark:border-white/10', className)}
      style={{ left: Math.max(16, Math.min(anchor.left + 8, window.innerWidth - 956)), bottom: window.innerHeight - anchor.top + 6 }}
    >
      {children}
    </div>
  )
}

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
  sheet: (anchor: DOMRect, close: () => void) => ReactNode
}) {
  const lineRef = useRef<HTMLDivElement>(null)
  const [anchor, setAnchor] = useState<DOMRect | null>(null)
  useLayoutEffect(() => { if (open && lineRef.current) setAnchor(lineRef.current.getBoundingClientRect()) }, [open])
  return (
    <div ref={lineRef} className="relative flex items-center gap-1 border-t border-border/60 px-2 py-1.5 text-caption">
      {share !== null && (
        <div className="absolute inset-x-0 top-[-1px] h-px">
          <div className="h-full bg-tone-blue transition-[width] duration-300" style={{ width: `${Math.round(share * 100)}%` }} />
        </div>
      )}
      <button
        type="button"
        onClick={() => onOpenChange(!open)}
        // The sheet closes on a click outside it; this button toggles it instead
        onMouseDown={e => e.stopPropagation()}
        aria-expanded={open}
        title={title}
        className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-muted-foreground hover:bg-muted-foreground/10 focus:outline-none focus-visible:ring-1 focus-visible:ring-info-vivid/50"
      >
        <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', SYNC_TONE_DOT[tone])} />
        <span className="truncate">{text}</span>
      </button>
      <button
        type="button"
        disabled={action.disabled}
        onClick={action.onClick}
        title={action.title}
        className={cn(SYNC_ACTION, 'inline-flex shrink-0 items-center gap-1 px-1.5 py-1 font-medium')}
      >
        <APP_ICONS.refresh className={cn('h-3 w-3', action.spinning && 'animate-spin motion-reduce:animate-none')} />{action.label}
      </button>
      {open && anchor && createPortal(sheet(anchor, () => onOpenChange(false)), document.body)}
    </div>
  )
}
