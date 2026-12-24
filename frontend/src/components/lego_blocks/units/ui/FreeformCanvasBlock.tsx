import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Grip, Minimize2 } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { FreeformMapBlock } from '@/components/lego_blocks/units/ui/FreeformMapBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { ZoomCornerBlock } from '@/components/lego_blocks/units/ui/ZoomCornerBlock'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { useFreeformHandsBlock } from '@/components/lego_blocks/hooks/units/useFreeformHandsBlock'
import { useFreeformSizesBlock } from '@/components/lego_blocks/hooks/units/useFreeformSizesBlock'
import { useFreeformTrackpadBlock } from '@/components/lego_blocks/hooks/units/useFreeformTrackpadBlock'
import { useFreeformViewBlock } from '@/components/lego_blocks/hooks/units/useFreeformViewBlock'
import { freeformDotsStyleBlock, freeformMapScaleBlock, zoomFreeformViewBlock } from '@/services/lego_blocks/units/freeformCanvasViewBlock'
import { cn } from '@/lib/utils'

// A board as a canvas, the way Freeform shows one: the board itself is the canvas.
// It opens at full size, the board's top left in line with the text above; drags to move, and pinches (or
// ctrl-scrolls) to zoom around the pointer; a plain scroll moves it too. The
// dots, when on, are drawn on the canvas and move and scale with the board,
// so the board reads as one sheet with no frame around it.
//
//   useFreeformViewBlock      where the board stands, and every way to move it
//   useFreeformSizesBlock     measures the board and the window, and opens it in its place
//   useFreeformHandsBlock     the mouse, fingers and the Pencil
//   useFreeformTrackpadBlock  the trackpad and the wheel
//   freeformCanvasViewBlock   the arithmetic of all of them

export default function FreeformCanvasBlock({
  dots,
  onDotsChange,
  fill = false,
  bare = false,
  inPanel = false,
  children,
}: {
  /** The board is the page: the canvas fills the area it is given, and the
   *  board opens centred in it (or at its left edge, when wider than the view). */
  fill?: boolean
  /** No sheet of its own: the board sits on the page's background (until it is made full screen). */
  bare?: boolean
  /** The page stands in a side panel: the board opens fitted to its width (up to
   *  the furthest `data-board-reads`, when wider things than the text stand on the board) and follows it until it is
   *  moved by hand; the map shows only beside the board, never over it; no full screen (the panel has
   *  "Open full page"). */
  inPanel?: boolean
  dots: boolean
  /** When the page keeps its own dots setting; otherwise the canvas keeps one. */
  onDotsChange?: (next: boolean) => void
  children: ReactNode
}) {
  // Dots on or off, and full screen: always in the corner control.
  const [ownDots, setOwnDots] = useState(dots)
  const dotsOn = onDotsChange ? dots : ownDots
  const toggleDots = () => (onDotsChange ? onDotsChange(!dots) : setOwnDots(v => !v))
  const [expanded, setExpanded] = useState(false)
  // Deaf to keys while its place is hidden behind another (the shell keeps places mounted).
  const shownRef = useRouteActivityListenerBlock(() => {})
  useEffect(() => {
    if (!expanded) return
    const onKey = (e: KeyboardEvent) => { if (shownRef.current && e.key === 'Escape') setExpanded(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [expanded, shownRef])
  const [byHandScreen] = useState(() => {
    try { return window.matchMedia('(pointer: coarse)').matches } catch { return false }
  })

  const viewportRef = useRef<HTMLDivElement | null>(null)
  const contentRef = useRef<HTMLDivElement | null>(null)
  const { view, moving, mover } = useFreeformViewBlock()
  const { world, visible, content, mapBoxes, start } = useFreeformSizesBlock({ viewportRef, contentRef, mover, fill, inPanel })
  const { isTouched, handlers } = useFreeformHandsBlock(mover)
  useFreeformTrackpadBlock(viewportRef, mover, isTouched)

  const zoomBy = (factor: number) => {
    const el = viewportRef.current
    mover.move(now => zoomFreeformViewBlock(now, factor, el ? el.clientWidth / 2 : 0, el ? el.clientHeight / 2 : 0))
  }
  const mapScale = freeformMapScaleBlock({ world, view: visible, contentW: content.w, start, inPanel })
  // While the board moves it is its own layer and the cards do not answer
  // the pointer, so a pan only slides a picture instead of redrawing every
  // card and its hover. Not on touch screens: on the iPad a whole board as
  // one layer is memory WebKit may kill the page for (docs/contracts/IOS-MEMORY.md).
  const asPicture = moving && !byHandScreen

  return (
    <div
      ref={viewportRef}
      {...handlers}
      className={cn(
        'cursor-grab touch-none overflow-hidden active:cursor-grabbing',
        bare && !expanded ? 'bg-transparent' : 'bg-sheet',
        // By hand a drag moves the board; it must not also start selecting
        // text or raise the long-press menu.
        byHandScreen && 'select-none [-webkit-touch-callout:none]',
        // Full screen fills the app window; Esc or the button brings it back.
        expanded ? 'fixed inset-0 z-[60]' : fill ? 'relative h-full' : 'relative h-[calc(100vh-7rem)] min-h-[640px]',
      )}
    >
      {/* The dots on a sheet of their own under the board: moving them redraws only them, not the cards. */}
      {dotsOn && <div aria-hidden style={freeformDotsStyleBlock(view)} className="pointer-events-none absolute inset-0" />}
      {/* The square world, moved and scaled as one; the board sits centred in it */}
      <div
        style={{
          transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
          transformOrigin: '0 0',
          width: world.side || undefined,
          height: world.side || undefined,
          willChange: asPicture ? 'transform' : undefined,
        }}
        className="absolute left-0 top-0"
      >
        <div
          ref={contentRef}
          style={{ position: 'absolute', left: world.ox, top: world.oy, width: 'max-content', pointerEvents: asPicture ? 'none' : undefined }}
          className="cursor-default"
        >
          {children}
        </div>
      </div>

      <ZoomCornerBlock
        scale={view.scale}
        onZoomOut={() => zoomBy(1 / 1.2)}
        onZoomIn={() => zoomBy(1.2)}
        onReset={() => mover.reset(start)}
        resetLabel={start.scale === 1 ? 'Back to full size' : inPanel ? 'Back to the whole width' : 'Back to the whole board'}
        before={<IconButtonBlock size="sm" icon={Grip} label={dotsOn ? 'Dots off' : 'Dots on'} on={dotsOn} onClick={toggleDots} />}
        after={!inPanel && <IconButtonBlock size="sm" icon={expanded ? Minimize2 : APP_ICONS.expand} label={expanded ? 'Exit full screen (Esc)' : 'Full screen'} onClick={() => setExpanded(v => !v)} />}
        map={mapScale > 0 && (
          <FreeformMapBlock
            boxes={mapBoxes}
            side={world.side}
            scale={mapScale}
            visible={visible}
            view={view}
            onMoveTo={(x, y) => mover.move(now => ({ ...now, x: visible.w / 2 - x * now.scale, y: visible.h / 2 - y * now.scale }))}
          />
        )}
      />
    </div>
  )
}
