import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { nextOverlayLayerBlock, openOverlayBlock, overlayStopsBlock } from '@/services/lego_blocks/units/overlayStackBlock'

export interface OverlayBlock {
  /** Its z-index: its usual one, or just above what it was opened from. */
  layer: number
  /** False while the place it was opened from is hidden behind another: hide it, do not remove it. */
  shown: boolean
}

/**
 * How everything that floats over the page behaves (overlayStackBlock): its layer, Escape, a press
 * outside, Tab, and focus going in and coming back. PopoverBlock, DialogBlock and the sheets are
 * built on it; use it directly only for a surface with a shape of its own.
 */
export function useOverlayBlock(scope: RefObject<Element | null>, { layer: usual, onClose, modal = false, focusIn = 'keyboard', anchor }: {
  /** Its layer when nothing is open beneath it. */
  layer: number
  /** Escape was pressed, or (not `modal`) somewhere outside was. */
  onClose: () => void
  /** Covers the page: a press outside is its own scrim's to answer, and Tab stays inside. */
  modal?: boolean
  /** Moves the focus in as it opens: always (a question), or only for a person on the keyboard. */
  focusIn?: 'always' | 'keyboard'
  /** The control it opened from, which closes it by itself when pressed. */
  anchor?: () => Element | null
}): OverlayBlock {
  const shown = useRouteActivityBlock()
  const [layer] = useState(() => nextOverlayLayerBlock(usual))
  // Read while drawing: once it is on screen, its own field may have taken the focus
  const [from] = useState(() => (typeof document === 'undefined' ? null : document.activeElement))
  const latest = useRef({ onClose, anchor })
  latest.current = { onClose, anchor }

  useEffect(() => {
    if (!shown) return
    const close = () => latest.current.onClose()
    return openOverlayBlock({ scope: () => scope.current, anchor: () => latest.current.anchor?.() ?? null, layer, modal, onEscape: close, onPressOutside: close })
  }, [shown, scope, layer, modal])

  const last = useRef<Element | null>(null)
  useLayoutEffect(() => {
    const element = scope.current
    if (!element) return
    const byKeyboard = () => document.documentElement.hasAttribute('data-keyboard-nav')
    if (!element.contains(document.activeElement) && (last.current || focusIn === 'always' || byKeyboard())) {
      const surface = element.matches('[role="dialog"]') ? element : element.querySelector('[role="dialog"]')
      const target = last.current ?? (modal ? surface : overlayStopsBlock(element)[0])
      if (target instanceof HTMLElement) target.focus({ preventScroll: true })
    }
    return () => {
      const at = document.activeElement
      if (at && at !== document.body && !element.contains(at)) return
      last.current = element.contains(at) ? at : null
      // On a touch screen a field given the focus back would bring its keyboard up again
      const field = from?.matches('input, textarea, [contenteditable="true"]') && !byKeyboard() && window.matchMedia?.('(pointer: coarse)').matches
      if (from instanceof HTMLElement && from !== document.body && from.isConnected && !field) from.focus({ preventScroll: true })
    }
  }, [scope, from, modal, focusIn])

  return { layer, shown }
}

/** The wrapper of a sheet or dialog: its own layer, and hidden, not removed, while its place is
 *  hidden, so what is typed in it stays (DURABILITY). */
export function overlayWrapperBlock({ layer, shown }: OverlayBlock) {
  return {
    style: { position: 'relative', zIndex: layer, ...(shown ? null : { visibility: 'hidden', pointerEvents: 'none' }) } satisfies CSSProperties as CSSProperties,
    'aria-hidden': shown ? undefined : true,
  }
}
