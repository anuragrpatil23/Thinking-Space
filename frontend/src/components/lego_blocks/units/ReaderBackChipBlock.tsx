import { X } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { cn } from '@/lib/utils'

/* The way back after a jump, over the foot of the page. PDF and EPUB. */
export default function ReaderBackChipBlock({ label, onBack, onDismiss, raised = false }: {
  label: string
  onBack: () => void
  onDismiss: () => void
  /** Clear of the page scrubber. */
  raised?: boolean
}) {
  return (
    <div
      className={cn(
        'absolute left-1/2 z-20 flex -translate-x-1/2 items-center gap-0.5 whitespace-nowrap rounded-full border border-border/60 bg-glass/90 p-1 text-xs shadow-float backdrop-blur-xl',
        raised ? 'bottom-20' : 'bottom-5',
      )}
    >
      <button
        type="button"
        className="ltm-touch-target flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium text-foreground transition-colors hover:bg-muted"
        onClick={onBack}
      >
        <APP_ICONS.back className="h-3.5 w-3.5" strokeWidth={1.75} />
        {label}
      </button>
      <button
        type="button"
        title="Dismiss"
        aria-label="Dismiss"
        className="ltm-touch-target flex items-center justify-center rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        onClick={onDismiss}
      >
        <X className="h-3.5 w-3.5" strokeWidth={1.75} />
      </button>
    </div>
  )
}
