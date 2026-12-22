import { useLayoutEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { HIDDEN_OVERLAY_STYLE, useOverlayBlock } from '@/components/lego_blocks/hooks/shared/useOverlayBlock'
import { keepOverlayPlacedBlock, type OverlayAnchorBlock, type OverlayPlaceBlock } from '@/services/lego_blocks/units/placeOverlayBlock'
import { cn } from '@/lib/utils'

export interface PopoverBlockProps extends OverlayPlaceBlock {
  /** What it hangs on: the ref of the button that opened it (it follows the button, and closes when
   *  the button scrolls away), a box on the window, or the point of a right-click. */
  anchor: RefObject<Element | null> | OverlayAnchorBlock
  /** The button that opens and closes it, when it hangs on something else. */
  opener?: RefObject<Element | null>
  /** Escape, a press outside, or its anchor gone. */
  onClose: () => void
  children: ReactNode
  /** Its name for a screen reader. */
  label?: string
  role?: 'dialog' | 'menu' | 'listbox'
  width?: CSSProperties['width']
  /** Its corners, padding and type. Its colour, shadow and place are its own. */
  className?: string
  /** `false` when a part of it scrolls (`min-h-0 flex-1 overflow-y-auto`) while a header or footer stays. */
  scroll?: boolean
  /** A phone's form of the same thing: across the bottom of the screen, above the keyboard. */
  asSheet?: boolean
  layer?: number
  /** `never` for a list under a field that is still typed in. */
  focusIn?: 'keyboard' | 'never'
}

/**
 * A small panel or menu tied to the thing it came from. It handles every awkward place itself: it
 * turns to the other side or moves along when there is no room, is never taller than the room there
 * is (it scrolls inside), follows its anchor, and stays above the sheet it was opened from.
 */
export function PopoverBlock({
  anchor, opener, onClose, children, label, role = 'dialog', width, className, scroll = true, asSheet = false, layer = 90, focusIn,
  side, align, gap, maxHeight, maxWidth,
}: PopoverBlockProps) {
  const surface = useRef<HTMLDivElement | null>(null)
  const anchorNow = () => ('current' in anchor ? anchor.current : anchor)
  const overlay = useOverlayBlock(surface, {
    layer,
    focusIn,
    onClose,
    anchor: () => { const now = opener ? opener.current : anchorNow(); return now instanceof Element ? now : null },
  })
  const latest = useRef({ onClose, place: {} as OverlayPlaceBlock })
  latest.current = { onClose, place: { side, align, gap, maxHeight, maxWidth } }

  // A box or a point is a new object each time it is drawn: what counts is where it is
  const at = 'current' in anchor || anchor instanceof Element ? anchor : null
  const spot = at ? '' : JSON.stringify(anchor)
  useLayoutEffect(() => {
    const element = surface.current
    const target: OverlayAnchorBlock | null = at ? ('current' in at ? at.current : at) : JSON.parse(spot)
    if (!element || !target || asSheet || !overlay.shown) return
    return keepOverlayPlacedBlock(element, target, () => latest.current.place, () => latest.current.onClose())
  }, [at, spot, asSheet, overlay.shown])

  // On the page's end, always: `fixed` is measured from the nearest transformed ancestor (the
  // canvas is one), and a scrolling ancestor would cut it off.
  return createPortal(
    <div
      ref={surface}
      role={role}
      aria-label={label}
      data-ltm-popover=""
      aria-hidden={overlay.shown ? undefined : true}
      className={cn(
        'ltm-popover fixed [-webkit-app-region:no-drag]',
        scroll ? 'overflow-y-auto overscroll-contain' : 'flex flex-col overflow-hidden [&>:only-child]:min-h-0',
        asSheet && 'inset-x-0 bottom-[var(--ltm-keyboard-inset,0px)] max-h-[min(75vh,calc(100dvh-var(--ltm-keyboard-inset,0px)-var(--ltm-safe-top,0px)-8px))] pb-[max(0.75rem,env(safe-area-inset-bottom))]',
        className,
      )}
      style={{ zIndex: overlay.layer, ...(asSheet ? null : { width, left: 0, top: 0 }), ...(overlay.shown ? null : HIDDEN_OVERLAY_STYLE) }}
    >
      {children}
    </div>,
    document.body,
  )
}
