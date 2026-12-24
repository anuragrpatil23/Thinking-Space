import { type ReactNode, type SyntheticEvent } from 'react'
import { Minus, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'

// The bottom right corner of a surface that zooms: its map, and under it −, the size and +. One place
// and one look for boards, Home's canvas and drawings. Where the content opens so that nothing lies
// under it: zoomCornerFitBlock. Solid, not glass: a blur over a canvas that moves costs 200 MB (weak-computers.md).

const keepToItself = (event: SyntheticEvent) => event.stopPropagation()

export function ZoomCornerBlock({ scale, onZoomIn, onZoomOut, onReset, resetLabel = 'Back to full size', minScale = 0, maxScale = Infinity, map, before, after, className }: {
  scale: number
  onZoomIn: () => void
  onZoomOut: () => void
  /** The size, pressed. */
  onReset: () => void
  resetLabel?: string
  /** Where the surface stops zooming: − and + go quiet there. */
  minScale?: number
  maxScale?: number
  /** The small picture of the whole. It stands in the middle of a frame as wide as the controls; one that says `w-full` fills it. */
  map?: ReactNode
  /** Further controls, left and right of the zoom. */
  before?: ReactNode
  after?: ReactNode
  className?: string
}) {
  const line = <span aria-hidden className="mx-0.5 h-4 w-px bg-border" />
  return (
    <div
      data-zoom-corner
      onPointerDown={keepToItself}
      onMouseDown={keepToItself}
      onDoubleClick={keepToItself}
      className={cn('pointer-events-none absolute bottom-4 right-4 z-30 flex select-none flex-col items-stretch gap-2 [&>*]:pointer-events-auto', className)}
    >
      {/* As wide as the row under it, whatever the map is: it asks for no width of its own. */}
      {map && <div className="flex w-0 min-w-full justify-center overflow-hidden rounded-lg border border-border bg-card p-1.5 shadow-sm">{map}</div>}
      <div className="flex items-center justify-between gap-1 rounded-full border border-border bg-card px-1.5 py-1 text-label text-muted-foreground shadow-sm">
        {before && <>{before}{line}</>}
        {/* A hair of room: after a few steps the scale lands beside its bound, not on it. */}
        <IconButtonBlock size="sm" icon={Minus} label="Zoom out" disabled={scale <= minScale + 0.001} onClick={onZoomOut} />
        <Button type="button" variant="outline" size="sm" className="min-w-[4rem] tabular-nums" onClick={onReset} title={resetLabel}>{Math.round(scale * 100)}%</Button>
        <IconButtonBlock size="sm" icon={Plus} label="Zoom in" disabled={scale >= maxScale - 0.001} onClick={onZoomIn} />
        {after && <>{line}{after}</>}
      </div>
    </div>
  )
}
