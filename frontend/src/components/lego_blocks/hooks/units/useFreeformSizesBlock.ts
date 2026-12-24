import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { FreeformMoverBlock } from '@/components/lego_blocks/hooks/units/useFreeformViewBlock'
import { freeformOpeningViewBlock, freeformWorldBlock, type FreeformWorldBlock } from '@/services/lego_blocks/units/freeformCanvasViewBlock'

/** A coloured note on the board, for the map: in the world's own coordinates. */
export interface FreeformMapBoxBlock { x: number; y: number; w: number; h: number; color: string }

// How long the board's size must hold still before the map's boxes are read
// again (reading them walks every box on the board).
const MAP_READ_MS = 250

// The coloured notes on the board, as boxes in board coordinates.
function readMapBoxesBlock(content: HTMLElement, scale: number): FreeformMapBoxBlock[] {
  const origin = content.getBoundingClientRect()
  const boxes: FreeformMapBoxBlock[] = []
  for (const el of Array.from(content.querySelectorAll<HTMLElement>('section, span, div'))) {
    const bg = getComputedStyle(el).backgroundColor
    if (!bg || bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)' || bg === 'rgb(255, 255, 255)') continue
    const r = el.getBoundingClientRect()
    if (r.width * r.height < 400 * scale * scale) continue
    boxes.push({ x: (r.left - origin.left) / scale, y: (r.top - origin.top) / scale, w: r.width / scale, h: r.height / scale, color: bg })
    if (boxes.length >= 400) break
  }
  return boxes
}

/** How wide the board is to be shown: in a panel, up to the furthest thing marked to be read. */
function widthToFitBlock(content: HTMLElement, inPanel: boolean): number {
  if (!inPanel) return content.offsetWidth
  const box = content.getBoundingClientRect()
  const drawn = box.width / content.offsetWidth || 1
  const ends = [...content.querySelectorAll('[data-board-reads]')].map(el => (el.getBoundingClientRect().right - box.left) / drawn)
  return ends.length > 0 ? Math.min(content.offsetWidth, Math.ceil(Math.max(...ends))) : content.offsetWidth
}

/**
 * Measures the board and the visible area whenever either changes size (positions load in, the
 * window resizes), and places the board: where it opens, and so that it stays put when it grows.
 */
export function useFreeformSizesBlock({ viewportRef, contentRef, mover, fill, inPanel }: {
  viewportRef: RefObject<HTMLDivElement | null>
  contentRef: RefObject<HTMLDivElement | null>
  mover: FreeformMoverBlock
  fill: boolean
  inPanel: boolean
}) {
  const [sizes, setSizes] = useState({ world: { side: 0, ox: 0, oy: 0 }, visible: { w: 0, h: 0 }, content: { w: 0, h: 0 } })
  const [mapBoxes, setMapBoxes] = useState<FreeformMapBoxBlock[]>([])
  const placed = useRef(false)
  const worldRef = useRef<FreeformWorldBlock | null>(null)
  const openingFor = useCallback(
    (now: typeof sizes) => freeformOpeningViewBlock({ world: now.world, view: now.visible, content: now.content, fill, inPanel }),
    [fill, inPanel],
  )

  useEffect(() => {
    const viewport = viewportRef.current
    const content = contentRef.current
    if (!viewport || !content || typeof ResizeObserver === 'undefined') return
    let mapTimer: ReturnType<typeof setTimeout> | null = null
    let last: { w: number; h: number } | null = null
    const readMap = () => {
      mapTimer = null
      const world = worldRef.current
      if (!world) return
      setMapBoxes(readMapBoxesBlock(content, mover.now().scale).map(b => ({ ...b, x: b.x + world.ox, y: b.y + world.oy })))
    }
    const measure = () => {
      const size = { w: content.offsetWidth, h: content.offsetHeight }
      const now = {
        world: freeformWorldBlock(size),
        visible: { w: viewport.clientWidth, h: viewport.clientHeight },
        content: { w: widthToFitBlock(content, inPanel), h: size.h },
      }
      const before = worldRef.current
      worldRef.current = now.world
      mover.setRoom(now.world, now.visible)
      setSizes(now)
      // Never for the window alone: the boxes are in the board's coordinates.
      if (!last) readMap()
      else if (size.w !== last.w || size.h !== last.h) {
        if (mapTimer !== null) clearTimeout(mapTimer)
        mapTimer = setTimeout(readMap, MAP_READ_MS)
      }
      last = size
      const { world } = now
      if (!placed.current && size.w > 0) {
        placed.current = true
        mover.place(() => openingFor(now))
      } else if (inPanel && placed.current && !mover.isMovedByHand()) {
        mover.place(() => openingFor(now))
      } else if (placed.current && before && (before.ox !== world.ox || before.oy !== world.oy)) {
        // The board grew or shrank (positions loaded in), so its place in the
        // square moved; move the view with it so the board stays put on screen.
        mover.place(v => ({ ...v, x: v.x - (world.ox - before.ox) * v.scale, y: v.y - (world.oy - before.oy) * v.scale }))
      }
    }
    const observer = new ResizeObserver(measure)
    observer.observe(viewport)
    observer.observe(content)
    measure()
    return () => {
      observer.disconnect()
      if (mapTimer !== null) clearTimeout(mapTimer)
    }
  }, [contentRef, inPanel, mover, openingFor, viewportRef])

  return { ...sizes, mapBoxes, start: openingFor(sizes) }
}
