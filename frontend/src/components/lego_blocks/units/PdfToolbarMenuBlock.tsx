import { useRef, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import ContextMenuBlock, { type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { cn } from '@/lib/utils'

/* One dropdown for the whole PDF toolbar.

   It exists so the toolbar's controls are literally the same component rather
   than merely similar ones. The first version mixed a native `<select>`, a
   shadcn `Button`, a borderless ghost icon and a bespoke trigger — four
   primitives with three heights, two corner radii and two chevron glyphs,
   sitting side by side. A native select in particular can never match, since
   its control is drawn by the platform.

   Trigger is `Button variant="outline"` — the same call every other
   toolbar control makes — so height, radius, focus ring and press animation
   come from one place and stay aligned when that place changes. Only its white
   sheet and edge go: beside a page of text the words are read, not the buttons. */
const QUIET_CLASS = 'bg-foreground/[0.06] shadow-none hover:bg-foreground/[0.09] active:bg-foreground/[0.12] active:shadow-none'

export default function PdfToolbarMenuBlock({
  label,
  entries,
  title,
  active = false,
  className,
}: {
  label: ReactNode
  entries: ContextMenuEntryBlock[]
  title: string
  active?: boolean
  className?: string
}) {
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button
        ref={buttonRef}
        type="button"
        variant="outline"
        size="sm"
        on={active || undefined}
        className={cn(QUIET_CLASS, open && !active && 'bg-foreground/[0.12]', className)}
        title={title}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
      >
        {label}
        <ChevronDown className="opacity-50" strokeWidth={2} />
      </Button>

      {open && (
        <ContextMenuBlock
          position={buttonRef}
          onClose={() => setOpen(false)}
          entries={entries}
        />
      )}
    </>
  )
}
