import * as React from 'react'
import * as TooltipPrimitive from '@radix-ui/react-tooltip'

import { cn } from '@/lib/utils'
import { overlayInsetsBlock } from '@/services/lego_blocks/units/placeOverlayBlock'
import { useHoverGoneBlock } from '@/components/lego_blocks/hooks/shared/useHoverGoneBlock'
import { focusCameByTabBlock, windowLeftSinceBlock } from '@/services/lego_blocks/units/hoverGoneBlock'

/** A label that has said its name goes by itself, as macOS's own do. It also ends the one case
 *  no event tells of: the pointer resting on the title bar, which takes its moves for itself. */
export const LABEL_STAYS_MS = 10_000

const TooltipProvider = TooltipPrimitive.Provider

interface LabelBlock {
  trigger: React.MutableRefObject<HTMLButtonElement | null>
  /** When the person last asked for the label: the pointer on the thing, or Tab to it */
  askedAt: React.MutableRefObject<number>
}
const LabelContext = React.createContext<LabelBlock | null>(null)
const LabelOpenContext = React.createContext(true)

/**
 * A plain label: it opens for the pointer or for Tab, and goes when either is gone.
 * It cannot be hovered itself. Radix keeps a hoverable one open until the pointer
 * next moves inside the page, so a pointer that left over the window's edge left it
 * standing. For a label that holds something to reach, `disableHoverableContent={false}`.
 */
function Tooltip({ open: openProp, defaultOpen, onOpenChange, disableHoverableContent = true, ...props }: React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Root>) {
  const [openHere, setOpenHere] = React.useState(defaultOpen ?? false)
  const open = openProp ?? openHere
  const trigger = React.useRef<HTMLButtonElement | null>(null)
  const askedAt = React.useRef(Infinity)
  const change = (next: boolean) => {
    // Its delay ran out after the window was left
    if (next && windowLeftSinceBlock(askedAt.current)) return
    setOpenHere(next)
    onOpenChange?.(next)
  }
  const close = () => change(false)
  useHoverGoneBlock(open, close, trigger)
  const latestClose = React.useRef(close)
  latestClose.current = close
  React.useEffect(() => {
    if (!open || !disableHoverableContent) return
    const timer = window.setTimeout(() => latestClose.current(), LABEL_STAYS_MS)
    return () => window.clearTimeout(timer)
  }, [open, disableHoverableContent])
  const label = React.useMemo(() => ({ trigger, askedAt }), [])
  return (
    <LabelContext.Provider value={label}>
      <LabelOpenContext.Provider value={open}>
        <TooltipPrimitive.Root open={open} onOpenChange={change} disableHoverableContent={disableHoverableContent} {...props} />
      </LabelOpenContext.Provider>
    </LabelContext.Provider>
  )
}

const TooltipTrigger = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Trigger>
>(({ onPointerMove, onFocus, ...props }, ref) => {
  const label = React.useContext(LabelContext)
  const own = React.useCallback((node: HTMLButtonElement | null) => {
    if (label) label.trigger.current = node
    if (typeof ref === 'function') ref(node)
    else if (ref) ref.current = node
  }, [label, ref])
  return (
    <TooltipPrimitive.Trigger
      ref={own}
      onPointerMove={(event) => {
        onPointerMove?.(event)
        if (label) label.askedAt.current = performance.now()
      }}
      onFocus={(event) => {
        onFocus?.(event)
        // Radix opens for any focus; it leaves a prevented one alone
        if (!focusCameByTabBlock()) event.preventDefault()
        else if (label) label.askedAt.current = performance.now()
      }}
      {...props}
    />
  )
})
TooltipTrigger.displayName = TooltipPrimitive.Trigger.displayName

const TooltipContent = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(({ className, sideOffset = 6, ...props }, ref) => {
  // Closed, there is nothing to build: Radix draws its portal and three more pieces all the same,
  // for every label on the page each time the page is drawn.
  if (!React.useContext(LabelOpenContext)) return null
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        ref={ref}
        collisionPadding={overlayInsetsBlock()}
        sideOffset={sideOffset}
        className={cn(
          // Above any sheet or dialog the thing it names is in
          'pointer-events-none z-[160] max-w-[min(24rem,var(--radix-tooltip-content-available-width))] overflow-hidden break-words rounded-control bg-foreground px-2.5 py-1 text-label leading-4 font-medium text-background shadow-md',
          className,
        )}
        {...props}
      />
    </TooltipPrimitive.Portal>
  )
})
TooltipContent.displayName = TooltipPrimitive.Content.displayName

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider }
