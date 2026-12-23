import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { nextOverlayLayerBlock, openOverlayBlock, overlayStopsBlock } from '@/services/lego_blocks/units/overlayStackBlock'

/** Drawn while its place is hidden. Opacity too: something inside may set itself visible again, but cannot undo this. */
export const HIDDEN_OVERLAY_STYLE = { visibility: 'hidden', opacity: 0, pointerEvents: 'none' } as const

/** What each overlay was opened from. A sheet opened from a menu's row outlives the row: the focus goes back past the menu, to the menu's button. */
const openedFrom = new WeakMap<Element, Element | null>()

function stillThere(from: Element | null): Element | null {
  let to = from
  while (to && !to.isConnected) {
    let overlay: Element | null = to
    while (overlay && !openedFrom.has(overlay)) overlay = overlay.parentElement
    to = overlay ? openedFrom.get(overlay) ?? null : null
  }
  return to
}

/** For an overlay that stays on the page when it closes: React puts the focus back in it as it leaves the hook, so its owner sends it on. */
export function giveFocusBackBlock(overlay: Element): void {
  const back = overlay.contains(document.activeElement) ? stillThere(openedFrom.get(overlay) ?? null) : null
  if (back instanceof HTMLElement) back.focus({ preventScroll: true })
}

export interface OverlayBlock {
  /** Its z-index: its usual one, or just above what it was opened from. */
  layer: number
  /** False while the place it was opened from is hidden behind another: hide it, do not remove it. */
  shown: boolean
}

/**
 * How everything that floats over the page behaves (overlayStackBlock): its layer, Escape, a press
 * outside, Tab, and focus going in and coming back. PopoverBlock and OverlaySurfaceBlock
 * are built on it, and everything else on those.
 */
export function useOverlayBlock(scope: RefObject<Element | null>, { layer: usual, onClose, modal = false, focusIn = 'keyboard', anchor }: {
  /** Its layer when nothing is open beneath it. */
  layer: number
  /** Escape was pressed, or (not `modal`) somewhere outside was. */
  onClose: () => void
  /** Covers the page: a press outside is its own scrim's to answer, and Tab stays inside. */
  modal?: boolean
  /** Moves the focus in as it opens: always (a question), only for a person on the keyboard, or never (a list under a field still typed in). */
  focusIn?: 'always' | 'keyboard' | 'never'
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

  // As the place itself is hidden (KeptLayerBlock): nothing in it can be focused or pressed,
  // whatever its own styles say. React 18 does not know the attribute.
  useLayoutEffect(() => {
    if (scope.current instanceof HTMLElement) scope.current.inert = !shown
  }, [scope, shown])

  const shownNow = useRef(shown)
  shownNow.current = shown
  const last = useRef<Element | null>(null)
  useLayoutEffect(() => {
    const element = scope.current
    if (!element) return
    openedFrom.set(element, from)
    const byKeyboard = () => document.documentElement.hasAttribute('data-keyboard-nav')
    // One that opens behind another place (its work finished late) takes nothing from the place in front
    if (shownNow.current && focusIn !== 'never' && !element.contains(document.activeElement) && (last.current || focusIn === 'always' || byKeyboard())) {
      const surface = element.matches('[role="dialog"]') ? element : element.querySelector('[role="dialog"]')
      const target = last.current ?? (modal ? surface : overlayStopsBlock(element)[0])
      if (target instanceof HTMLElement) target.focus({ preventScroll: true })
    }
    return () => {
      if (!shownNow.current) return
      const at = document.activeElement
      if (at && at !== document.body && !element.contains(at)) return
      last.current = element.contains(at) ? at : null
      // On a touch screen a field given the focus back would bring its keyboard up again
      const back = stillThere(from)
      const field = back?.matches('input, textarea, [contenteditable="true"]') && !byKeyboard() && window.matchMedia?.('(pointer: coarse)').matches
      if (back instanceof HTMLElement && back !== document.body && !field) back.focus({ preventScroll: true })
    }
  }, [scope, from, modal, focusIn])

  return { layer, shown }
}
