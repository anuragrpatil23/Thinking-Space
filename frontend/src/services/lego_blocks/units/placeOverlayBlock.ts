// Where something that floats goes: beside its anchor, on the other side when there is no room,
// moved along the edge, and never taller or wider than the room there is. floating-ui does the
// geometry (Radix's tooltip uses the same copy); this says what the room is.
import { autoUpdate, computePosition, flip, hide, offset, shift, size, type Placement } from '@floating-ui/dom'

import { isNativeChromeImmersedBlock } from '@/services/lego_blocks/units/nativeChromeImmersionBlock'

export type OverlayRectBlock = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>
/** A control, a box on the window, or a point (where the right-click was). */
export type OverlayAnchorBlock = Element | OverlayRectBlock | { x: number; y: number }

export interface OverlayPlaceBlock {
  side?: 'top' | 'bottom' | 'left' | 'right'
  align?: 'start' | 'center' | 'end'
  /** Between it and its anchor. */
  gap?: number
  /** Never taller than this, whatever the room. */
  maxHeight?: number | (() => number)
  maxWidth?: number
}

/** Kept clear at the window's edges. */
export const OVERLAY_MARGIN = 8

/* On the page's root, written there by App.tsx and, for the safe areas on an iPhone and iPad, by the shell itself
   (tellSafeArea), under the name base.css takes --ltm-safe-* from. Read from its own style, which costs no layout. */
const inset = (name: string) => {
  const written = (property: string) => parseFloat(document.documentElement.style.getPropertyValue(property))
  return written(`--ltm-${name}`) || written(`--${name.replace('safe-', 'safe-area-inset-')}`) || 0
}

/** The iPhone's dock, which floats over the page's end (resolvedBottomChromeHeight, TopChromeView.swift) and covered the last rows of a menu. */
const PHONE_DOCK = 64
const dock = () => (document.documentElement.getAttribute('data-ltm-ios-phone') === 'true' && !isNativeChromeImmersedBlock() ? PHONE_DOCK + OVERLAY_MARGIN : 0)

/** Kept clear at each edge: the margin, the safe areas, the iPhone's dock and the on-screen keyboard. Radix's own placing takes it as it is. */
export function overlayInsetsBlock() {
  const edge = (name: string) => Math.max(OVERLAY_MARGIN, inset(name))
  return {
    left: edge('safe-left'),
    top: edge('safe-top'),
    right: edge('safe-right'),
    bottom: Math.max(edge('safe-bottom') + dock(), inset('keyboard-inset') + OVERLAY_MARGIN),
  }
}

/** The part of the window an overlay may use. */
export function overlayRoomBlock() {
  const { left, top: above, right, bottom: below } = overlayInsetsBlock()
  let top = above
  let bottom = window.innerHeight - below
  // The keyboard where the app is not told of it. Not while pinched in: the room would be the magnified bit
  const seen = window.visualViewport
  if (seen && Math.abs(seen.scale - 1) < 0.01) {
    top = Math.max(top, seen.offsetTop + OVERLAY_MARGIN)
    bottom = Math.min(bottom, seen.offsetTop + seen.height - OVERLAY_MARGIN)
  }
  return { x: left, y: top, width: Math.max(0, window.innerWidth - left - right), height: Math.max(0, bottom - top) }
}

const ORIGIN = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(value, high))

function limit(surface: HTMLElement, place: OverlayPlaceBlock, width: number, height: number) {
  const cap = typeof place.maxHeight === 'function' ? place.maxHeight() : place.maxHeight ?? Infinity
  surface.style.maxHeight = `${Math.floor(Math.min(cap, height))}px`
  surface.style.maxWidth = `${Math.floor(Math.min(place.maxWidth ?? Infinity, width))}px`
}

async function put(surface: HTMLElement, anchor: OverlayAnchorBlock, place: OverlayPlaceBlock): Promise<boolean> {
  const room = overlayRoomBlock()
  const bounds = { boundary: [], rootBoundary: room }
  const point = !(anchor instanceof Element) && !('right' in anchor)
  const align = place.align ?? 'start'
  const placement = `${place.side ?? 'bottom'}${align === 'center' ? '' : `-${align}`}` as Placement
  const reference = anchor instanceof Element ? anchor : {
    getBoundingClientRect: () => {
      const { left, top, right, bottom } = 'right' in anchor ? anchor : { left: anchor.x, top: anchor.y, right: anchor.x, bottom: anchor.y }
      return { x: left, y: top, left, top, right, bottom, width: right - left, height: bottom - top }
    },
  }
  if (point) limit(surface, place, room.width, room.height)
  const at = await computePosition(reference, surface, {
    strategy: 'fixed',
    placement,
    middleware: point
      // A menu at the pointer slides up from the bottom edge, as the Mac's do
      ? [shift({ ...bounds, crossAxis: true })]
      : [
          offset(place.gap ?? 4),
          flip(bounds),
          shift(bounds),
          size({ ...bounds, apply: ({ availableHeight, availableWidth }) => limit(surface, place, availableWidth, Math.max(availableHeight, Math.min(96, room.height))) }),
          hide(),
        ],
  })
  const [side, end] = at.placement.split('-') as [keyof typeof ORIGIN, string | undefined]
  surface.style.left = `${Math.round(clamp(at.x, room.x, room.x + room.width - surface.offsetWidth))}px`
  surface.style.top = `${Math.round(clamp(at.y, room.y, room.y + room.height - surface.offsetHeight))}px`
  const across = end === 'end' ? 'right' : end === 'start' ? 'left' : 'center'
  surface.style.transformOrigin = side === 'top' || side === 'bottom' ? `${ORIGIN[side]} ${across}` : `${ORIGIN[side]} center`
  return !(anchor instanceof Element) || (anchor.isConnected && !at.middlewareData.hide?.referenceHidden)
}

/** Places it, and again whenever the window, the anchor or its own size changes. Returns the stop. */
export function keepOverlayPlacedBlock(surface: HTMLElement, anchor: OverlayAnchorBlock, place: () => OverlayPlaceBlock, onAnchorGone: () => void): () => void {
  let live = true
  let seen = false
  // Before it is measured: a list taller than the window is measured as what will be shown
  const room = overlayRoomBlock()
  limit(surface, place(), room.width, room.height)
  const stop = autoUpdate(anchor instanceof Element ? anchor : { getBoundingClientRect: () => new DOMRect() }, surface, () => {
    void put(surface, anchor, place()).then((there) => {
      if (!live) return
      if (there) seen = true
      else if (seen) onAnchorGone()
    })
  })
  return () => { live = false; stop() }
}
