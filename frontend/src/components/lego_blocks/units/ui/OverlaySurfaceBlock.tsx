import { useRef, type HTMLAttributes, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { HIDDEN_OVERLAY_STYLE, useOverlayBlock } from '@/components/lego_blocks/hooks/shared/useOverlayBlock'

/**
 * What every sheet and dialog stands in: over the page, on its own layer (above what it was opened
 * from), closed by Escape when it is the top one, with Tab kept inside and the focus given back.
 * The scrim and the panel inside are the caller's; give the panel `role="dialog"` and
 * `tabIndex={-1}`. For something small tied to a button, use PopoverBlock instead.
 */
export function OverlaySurfaceBlock({ layer, onClose, focusIn, inPlace = false, children, ...rest }: {
  layer: number
  /** Escape. A press on the scrim is the caller's `onClick`. */
  onClose: () => void
  focusIn?: 'always' | 'keyboard'
  /** Drawn where it is written, not at the page's end: for content whose styles depend on where it is.
   *  Opened from another sheet it goes to the page's end all the same: the app is a layer of its own, and
   *  nothing inside it can be drawn above a sheet outside it. */
  inPlace?: boolean
  children: ReactNode
} & Omit<HTMLAttributes<HTMLDivElement>, 'style' | 'children'>) {
  const scope = useRef<HTMLDivElement | null>(null)
  const overlay = useOverlayBlock(scope, { layer, modal: true, onClose, focusIn })
  const surface = (
    // Hidden, not removed, while its place is hidden: what is typed in it stays (DURABILITY).
    <div
      {...rest}
      ref={scope}
      style={{ position: 'relative', zIndex: overlay.layer, ...(overlay.shown ? null : HIDDEN_OVERLAY_STYLE) }}
      aria-hidden={overlay.shown ? undefined : true}
    >
      {children}
    </div>
  )
  return inPlace && overlay.layer === layer ? surface : createPortal(surface, document.body)
}
