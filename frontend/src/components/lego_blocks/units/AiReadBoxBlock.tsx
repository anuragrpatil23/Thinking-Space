// The "AI read" box: what an AI took from something, set apart in violet so it
// is never mistaken for the source itself. One line closed; open, every point.
// The Feed article's summary box is the original; documents use this one.
import { useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/lego_blocks/units/ui/button'
import ChipBadgeBlock from '@/components/lego_blocks/units/ChipBadgeBlock'

export default function AiReadBoxBlock({ lead, points = [], model, label = 'AI read', defaultOpen = false, className }: {
  /** The one line shown closed */
  lead: ReactNode
  /** Everything else, shown open */
  points?: ReactNode[]
  /** Who read it, for the label's tooltip */
  model?: string
  label?: string
  defaultOpen?: boolean
  className?: string
}) {
  const [open, setOpen] = useState(defaultOpen)
  const more = points.length > 0
  return (
    <div className={cn('rounded-control bg-tone-violet-vivid/5 px-4 py-2.5 text-body leading-snug text-foreground/80', className)}>
      <div className={cn('flex gap-2', open && more ? 'items-start' : 'items-center')}>
        <ChipBadgeBlock tone="violet" size="sm" title={model ?`Read by ${model}` : undefined}>{label}</ChipBadgeBlock>
        <span className={cn('min-w-0 flex-1', !open && 'truncate')}>{lead}</span>
        {more && (
          <Button
            type="button"
            variant="link"
            size="sm"
            className="-my-1 shrink-0"
            aria-expanded={open}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setOpen(v => !v)}
          >
            {open ? 'Hide' : `+${points.length} more`}
          </Button>
        )}
      </div>
      {open && more && (
        <ul className="mt-2 max-h-[45vh] list-disc space-y-1.5 overflow-y-auto pl-4 marker:text-tone-violet-vivid">
          {points.map((point, i) => <li key={i}>{point}</li>)}
        </ul>
      )}
    </div>
  )
}
