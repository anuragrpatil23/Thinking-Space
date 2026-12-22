import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { nextOverlayLayerBlock } from '@/services/lego_blocks/units/overlayStackBlock'
import { keepOverlayPlacedBlock, type OverlayPlaceBlock, type OverlayRectBlock } from '@/services/lego_blocks/units/placeOverlayBlock'
import { cn } from '@/lib/utils'

/**
 * A card shown while the pointer rests on something: a glance, never pressed, so what it covers
 * can still be. It stays inside the window as a popover does. When it goes is the caller's
 * (useHoverGoneBlock). A few words naming a control are a Tooltip.
 */
export function HoverCardBlock({ anchor, side = 'bottom', align = 'start', gap = 8, width, className, children }: Pick<OverlayPlaceBlock, 'side' | 'align' | 'gap'> & {
  /** The box, on the window, of what the pointer rests on. */
  anchor: OverlayRectBlock
  width?: CSSProperties['width']
  className?: string
  children: ReactNode
}) {
  const card = useRef<HTMLDivElement | null>(null)
  const [layer] = useState(() => nextOverlayLayerBlock(130))
  const { left, top, right, bottom } = anchor
  useLayoutEffect(() => {
    if (!card.current) return
    return keepOverlayPlacedBlock(card.current, { left, top, right, bottom }, () => ({ side, align, gap }), () => {})
  }, [left, top, right, bottom, side, align, gap])
  return createPortal(
    <div ref={card} role="tooltip" data-ltm-popover="" className={cn('ltm-popover pointer-events-none fixed left-0 top-0 overflow-hidden', className)} style={{ zIndex: layer, width }}>
      {children}
    </div>,
    document.body,
  )
}
