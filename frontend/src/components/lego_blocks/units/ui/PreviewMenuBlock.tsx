import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { OverlaySurfaceBlock } from '@/components/lego_blocks/units/ui/OverlaySurfaceBlock'
import { cn } from '@/lib/utils'

// What a press and hold opens on a phone, as in Mail: the thing itself, larger,
// with its actions under it, over a dimmed page. The entries are the same shape
// as a context menu's (ContextMenuBlock), so a row can offer one list of actions
// to the Mac's right-click and the phone's long press. A tap outside, or Escape,
// closes it; it opens with the app's short scale (themes/motion.css; none with Reduce Motion).

export function PreviewMenuBlock({ preview, entries, onClose, label }: {
  preview: ReactNode
  entries: ContextMenuEntryBlock[]
  onClose: () => void
  /** What a screen reader calls the menu */
  label: string
}) {
  const anyChecked = entries.some(entry => 'checked' in entry && entry.checked !== undefined)

  return (
    <OverlaySurfaceBlock layer={60} onClose={onClose}>
    <div
      className="fixed inset-0 flex flex-col justify-center gap-3 ltm-scrim px-4 pb-[calc(env(safe-area-inset-bottom,0px)+1rem)] pt-[calc(var(--ltm-safe-top,0px)+1rem)]"
      onClick={onClose}
    >
      <div
        className="max-h-[42vh] shrink-0 overflow-hidden rounded-panel bg-card shadow-modal ltm-opens"
        onClick={event => event.stopPropagation()}
      >
        {preview}
      </div>
      <div
        role="menu"
        aria-label={label}
        className="ml-auto min-h-0 w-[min(17rem,100%)] overflow-y-auto overscroll-contain rounded-panel bg-card shadow-modal ltm-opens"
        onClick={event => event.stopPropagation()}
      >
        {entries.map(entry => ('kind' in entry
          ? <div key={entry.key} className="h-1.5 bg-muted" />
          : (
            <button
              key={entry.key}
              type="button"
              role="menuitem"
              disabled={entry.disabled}
              onClick={() => { onClose(); entry.onClick() }}
              className={cn(
                'ltm-touch-row flex min-h-11 w-full items-center gap-2 border-b-[0.5px] border-border/60 px-4 text-left text-section last:border-b-0 active:bg-muted disabled:opacity-45',
                entry.destructive && 'text-destructive',
              )}
            >
              {anyChecked && <span className="w-5 shrink-0 text-control-on">{entry.checked && <Check className="h-4 w-4" />}</span>}
              <span className="min-w-0 flex-1 truncate">{entry.label}</span>
              {entry.detail && <span className="shrink-0 text-body text-muted-foreground">{entry.detail}</span>}
            </button>
          )))}
      </div>
    </div>
    </OverlaySurfaceBlock>
  )
}
