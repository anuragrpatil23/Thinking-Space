import { useCallback, useEffect, useRef, useState } from 'react'
import { useCanvasPointersBlock } from '@/components/lego_blocks/hooks/shared/useCanvasPointersBlock'
import { useCanvasViewportBlock } from '@/components/lego_blocks/hooks/shared/useCanvasViewportBlock'
import { useCanvasWheelBlock } from '@/components/lego_blocks/hooks/shared/useCanvasWheelBlock'
import { keptInReachBlock, zoomedAroundBlock, type CanvasViewBlock, type PointBlock } from '@/components/lego_blocks/units/canvasViewBlock'

export type CanvasEdge = 'top' | 'right' | 'bottom' | 'left'

export interface UseInfiniteCanvasOptions {
  worldWidth?: number
  worldHeight?: number
  minScale?: number
  maxScale?: number
  initialScale?: number
  /** When true, the effective min scale never drops below the value that fits
   * the entire world into the current viewport — i.e. the user can't zoom out
   * past "the whole board is visible". Use for surfaces that should behave
   * like a bounded canvas instead of an infinite-feeling space. */
  clampMinScaleToFit?: boolean
  /** Fires when a pan attempt is clamped at the board boundary. Only fires
   * for wheel/trackpad pan; not for programmatic resetZoom / centerOnWorld /
   * zoom-driven clamping. */
  onEdgeHit?: (edge: CanvasEdge) => void
  /** Initial focus + fit. When set, the hook computes an initial scale that
   *  fits `contentWidth × contentHeight` into the viewport (clamped to
   *  min/max scale, ~0.95 of the smaller axis so there's a small margin) and
   *  centers (worldX, worldY) in the viewport. Applied once after the first
   *  viewport measurement — so small viewports (iPhone) don't open at scale 1
   *  with the content half-offscreen. */
  initialFocus?: {
    worldX: number
    worldY: number
    contentWidth?: number
    contentHeight?: number
  }
}

export interface UseInfiniteCanvasResult {
  transform: CanvasViewBlock
  containerRef: React.RefObject<HTMLDivElement>
  resetZoom: () => void
  /** Multiply the current scale by `factor`, anchored at the viewport centre
   * and clamped to [minScale, maxScale]. Backs the +/- buttons — pointer
   * position is irrelevant there, so the centre is the only sane anchor. */
  zoomBy: (factor: number) => void
  centerOnWorld: (worldX: number, worldY: number) => void
  worldWidth: number
  worldHeight: number
  minScale: number
  maxScale: number
  /** Cached viewport size (updates on resize only). Use this instead of
   * reading containerRef.current.clientWidth in render — that forces a
   * synchronous layout flush every frame during pan/zoom. */
  viewportWidth: number
  viewportHeight: number
}

export function useInfiniteCanvasBlock(
  opts: UseInfiniteCanvasOptions = {},
): UseInfiniteCanvasResult {
  const worldWidth = opts.worldWidth ?? 4500
  const worldHeight = opts.worldHeight ?? 3000
  const baseMinScale = opts.minScale ?? 0.25
  const maxScale = opts.maxScale ?? 1.5
  const initialScale = opts.initialScale ?? 1
  const clampMinScaleToFit = opts.clampMinScaleToFit ?? false

  const containerRef = useRef<HTMLDivElement | null>(null)
  const [transform, setTransform] = useState<CanvasViewBlock>(() => ({
    x: -worldWidth / 2 + (typeof window !== 'undefined' ? window.innerWidth / 2 : 0),
    y: -worldHeight / 2 + (typeof window !== 'undefined' ? window.innerHeight / 2 : 0),
    scale: initialScale,
  }))

  const transformRef = useRef(transform)
  transformRef.current = transform

  const onEdgeHitRef = useRef(opts.onEdgeHit)
  onEdgeHitRef.current = opts.onEdgeHit

  const { viewportRef, viewportSize } = useCanvasViewportBlock(containerRef)

  // When clampMinScaleToFit is on, the floor for zoom-out is the scale at
  // which the entire world fits inside the current viewport — keeps the user
  // from panning into infinite sky on bounded surfaces like F9.
  const minScale = (() => {
    if (!clampMinScaleToFit || viewportSize.width === 0 || viewportSize.height === 0) {
      return baseMinScale
    }
    const fitScale = Math.min(viewportSize.width / worldWidth, viewportSize.height / worldHeight)
    return Math.max(baseMinScale, fitScale)
  })()

  // Reads the cached size of the screen: does not make the page lay itself out.
  const clampTransform = useCallback(
    (t: CanvasViewBlock) => keptInReachBlock(t, viewportRef.current, { width: worldWidth, height: worldHeight }, clampMinScaleToFit),
    [viewportRef, worldWidth, worldHeight, clampMinScaleToFit],
  )

  // When the effective min scale rises (e.g. viewport just laid out, or the
  // window shrank), pull the current transform up to it so the user is never
  // stuck "below" the new floor.
  useEffect(() => {
    setTransform(prev => {
      if (prev.scale >= minScale) return prev
      return clampTransform(zoomedAroundBlock(prev, minScale, viewportSize.width / 2, viewportSize.height / 2))
    })
  }, [minScale, viewportSize.width, viewportSize.height, clampTransform])

  // Apply initialFocus once after the viewport has been measured. Done in an
  // effect (not initial useState) because we need the actual viewport dims to
  // pick a sane scale; on first paint the container hasn't laid out yet.
  const initialFocusAppliedRef = useRef(false)
  const initialFocusOpt = opts.initialFocus
  useEffect(() => {
    if (initialFocusAppliedRef.current) return
    if (!initialFocusOpt) return
    if (viewportSize.width === 0 || viewportSize.height === 0) return
    const cw = initialFocusOpt.contentWidth ?? worldWidth
    const ch = initialFocusOpt.contentHeight ?? worldHeight
    const fitScale = Math.min(viewportSize.width / cw, viewportSize.height / ch) * 0.95
    const scale = Math.min(maxScale, Math.max(minScale, fitScale))
    const x = viewportSize.width / 2 - initialFocusOpt.worldX * scale
    const y = viewportSize.height / 2 - initialFocusOpt.worldY * scale
    setTransform(clampTransform({ x, y, scale }))
    initialFocusAppliedRef.current = true
  }, [viewportSize, initialFocusOpt, worldWidth, worldHeight, minScale, maxScale, clampTransform])

  /** Move it to where a hand wants it, as far as it may go, and say which edge stopped it. */
  const moveTo = useCallback((wanted: CanvasViewBlock) => {
    const kept = clampTransform(wanted)
    setTransform(kept)
    const onEdgeHit = onEdgeHitRef.current
    if (!onEdgeHit) return
    // Further right than wanted: the hand had pulled it past the board's right edge. The other three alike.
    if (kept.x > wanted.x) onEdgeHit('right')
    else if (kept.x < wanted.x) onEdgeHit('left')
    if (kept.y > wanted.y) onEdgeHit('bottom')
    else if (kept.y < wanted.y) onEdgeHit('top')
  }, [clampTransform])

  /** Zoom `from` around a point of the screen, within the limits, and move it by `moved` with it. */
  const zoomTo = useCallback((from: CanvasViewBlock, scale: number, around: PointBlock, moved: PointBlock = { x: 0, y: 0 }) => {
    const zoomed = zoomedAroundBlock(from, Math.min(maxScale, Math.max(minScale, scale)), around.x, around.y)
    setTransform(clampTransform({ ...zoomed, x: zoomed.x + moved.x, y: zoomed.y + moved.y }))
  }, [minScale, maxScale, clampTransform])

  const hands = { containerRef, viewportRef, transformRef, moveTo, zoomTo }
  useCanvasWheelBlock(hands)
  useCanvasPointersBlock(hands)

  const resetZoom = useCallback(() => {
    setTransform(clampTransform({
      x: -worldWidth / 2 + window.innerWidth / 2,
      y: -worldHeight / 2 + window.innerHeight / 2,
      scale: 1,
    }))
  }, [worldWidth, worldHeight, clampTransform])

  const zoomBy = useCallback((factor: number) => {
    const { width: viewW, height: viewH } = viewportRef.current
    setTransform(prev => {
      const scale = Math.min(maxScale, Math.max(minScale, prev.scale * factor))
      return scale === prev.scale ? prev : clampTransform(zoomedAroundBlock(prev, scale, viewW / 2, viewH / 2))
    })
  }, [viewportRef, minScale, maxScale, clampTransform])

  const centerOnWorld = useCallback((worldX: number, worldY: number) => {
    const { width: viewW, height: viewH } = viewportRef.current
    setTransform(prev => clampTransform({
      ...prev,
      x: viewW / 2 - worldX * prev.scale,
      y: viewH / 2 - worldY * prev.scale,
    }))
  }, [viewportRef, clampTransform])

  return {
    transform,
    containerRef: containerRef as React.RefObject<HTMLDivElement>,
    resetZoom,
    zoomBy,
    centerOnWorld,
    worldWidth,
    worldHeight,
    minScale,
    maxScale,
    viewportWidth: viewportSize.width,
    viewportHeight: viewportSize.height,
  }
}
