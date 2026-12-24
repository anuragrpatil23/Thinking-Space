import type { SceneAnalysis } from '@/services/lego_blocks/integrations/excalidrawSceneAnalysisBlock'
import type { ExcalidrawViewportStateBlock } from '@/services/lego_blocks/integrations/excalidrawIntegrationBlock'

/* Where a drawing opens for editing. Its file keeps the view it was left at,
   which may show nothing: another window size, or a corner without shapes. */

type SceneBoundsBlock = NonNullable<SceneAnalysis['sceneBounds']>
interface SizeBlock { width: number; height: number }

/* A drawing this large shows more than one shape wherever it is worth being. */
const MANY_ELEMENTS_BLOCK = 1000
const MANY_ELEMENTS_IN_VIEW_BLOCK = 10

/** Whether the view shows enough of the drawing to leave it there: at a usable
 *  zoom, some shapes in it, and among them one that is not handwriting, if the
 *  drawing has any. */
export function viewShowsDrawingBlock({ view, size, bounds, centers, elementCount }: {
  view: ExcalidrawViewportStateBlock
  size: SizeBlock
  bounds: SceneBoundsBlock
  centers: SceneAnalysis['drawableCenters']
  elementCount: number
}): boolean {
  if (!(view.zoom >= 0.02 && view.zoom <= 4)) return false
  const left = -view.scrollX
  const top = -view.scrollY
  const right = left + size.width / view.zoom
  const bottom = top + size.height / view.zoom
  if (right < bounds.minX || left > bounds.maxX || bottom < bounds.minY || top > bounds.maxY) return false
  const seen = centers.filter(({ x, y }) => x >= left && x <= right && y >= top && y <= bottom)
  const enough = elementCount >= MANY_ELEMENTS_BLOCK ? MANY_ELEMENTS_IN_VIEW_BLOCK : 1
  return seen.length >= enough && (bounds.anchorCount === 0 || seen.some((center) => center.isAnchor))
}

/** The view with the middle of the shapes in the middle of the window. */
export function viewOnDrawingBlock({ zoom, size, bounds }: {
  zoom: number
  size: SizeBlock
  bounds: SceneBoundsBlock
}): ExcalidrawViewportStateBlock {
  const usable = Math.min(Math.max(zoom, 0.1), 2)
  const [x, y] = bounds.anchorCount > 0
    ? [bounds.medianAnchorCenterX, bounds.medianAnchorCenterY]
    : [bounds.medianCenterX, bounds.medianCenterY]
  return { scrollX: size.width / usable / 2 - x, scrollY: size.height / usable / 2 - y, zoom: usable }
}

interface ShapeBoxBlock { x: number; y: number; width: number; height: number }

/* An arrow's box is mostly empty, so it does not say something is there. */
const isShapeBlock = (element: unknown): element is ShapeBoxBlock => {
  const { type, x, y, width, height, isDeleted } = (element ?? {}) as Record<string, unknown>
  return !isDeleted && type !== 'arrow' && type !== 'line' && [x, y, width, height].every(Number.isFinite)
}

/** The view of a drawing too large to be seen whole at `zoom`: from its top left, or, when that corner is
 *  empty, as beside the root of a tree, with its first shape as near the middle as the drawing's edges let it. */
export function viewFromBeginningBlock({ zoom, size, bounds, margin, elements }: {
  zoom: number
  size: SizeBlock
  bounds: { minX: number; minY: number; width: number; height: number }
  margin: number
  elements: readonly unknown[]
}): ExcalidrawViewportStateBlock {
  const gap = margin / zoom
  const w = size.width / zoom
  const h = size.height / zoom
  const left = bounds.minX - gap
  const top = bounds.minY - gap
  const shapes = elements.filter(isShapeBlock)
  const first = shapes[0]
  if (!first || shapes.some((shape) => shape.x < left + w && shape.y < top + h)) return { zoom, scrollX: -left, scrollY: -top }
  const near = (middle: number, start: number, length: number, seen: number) => Math.max(start, Math.min(middle - seen / 2, start + length + 2 * gap - seen))
  return {
    zoom,
    scrollX: -near(first.x + first.width / 2, left, bounds.width, w),
    scrollY: -near(first.y + first.height / 2, top, bounds.height, h),
  }
}
