import { X } from 'lucide-react'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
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
      <Button
        type="button"
        onClick={onBack}
        variant="outline" size="sm"
      >
        <APP_ICONS.back strokeWidth={1.75} />
        {label}
      </Button>
      <IconButtonBlock icon={X} label="Dismiss" size="sm" onClick={onDismiss} />
    </div>
  )
}
