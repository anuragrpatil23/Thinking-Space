import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { FrozenRouteBlock } from '@/components/lego_blocks/units/FrozenRouteBlock'
import RouteActivityProviderBlock from '@/components/lego_blocks/units/RouteActivityProviderBlock'

/**
 * One layer of the shell's main area that stays mounted while another place is in front: every
 * kept place (KeptPlacesBlock), New Note and each Thinking Space tab. The only code that shows
 * and hides a place, so every place switches the same way (switching-places.md).
 *
 * The swap is instant: the layer in front and the one leaving change in the same commit, with no
 * fade. A hidden layer is
 * - `visibility: hidden` and `opacity: 0`: a descendant can set itself `visibility: visible`
 *   again, but nothing inside can undo its ancestor's opacity, so no part of it (a web view, an
 *   iframe, a page's own animation) can show through;
 * - `inert`: nothing in it can be clicked, focused or typed into, whatever its own styles say;
 * - clipped (`overflow: hidden`): a tall page behind adds nothing to the height the shared
 *   scroller can scroll, so it cannot leave the place in front scrolled into empty space;
 * - still: its animations are held (`data-ltm-place-hidden`, themes/motion.css). Unseen ones would
 *   have the whole window drawn at every screen refresh, for as long as the place is kept;
 * - told it is hidden (`useRouteActivityBlock()` is false) and frozen (FrozenRouteBlock), so it
 *   does no work for an address change it cannot see.
 */
export function KeptLayerBlock({ active, className, layerKey, children }: {
  active: boolean
  className: string
  /** Names the layer in the page, as `data-ltm-kept-place` (tests and the bench read it). */
  layerKey?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  // React 18 does not know the `inert` attribute; it is set on the element directly, before paint.
  useLayoutEffect(() => {
    if (ref.current) ref.current.inert = !active
  }, [active])
  return (
    <div
      ref={ref}
      className={className}
      style={active ? undefined : HIDDEN_LAYER_STYLE}
      aria-hidden={!active}
      data-ltm-kept-place={layerKey}
      data-ltm-place-hidden={active ? undefined : ''}
    >
      <RouteActivityProviderBlock active={active}>
        <FrozenRouteBlock active={active}>{children}</FrozenRouteBlock>
      </RouteActivityProviderBlock>
    </div>
  )
}

export const HIDDEN_LAYER_STYLE = { visibility: 'hidden', opacity: 0, pointerEvents: 'none', overflow: 'hidden' } as const
