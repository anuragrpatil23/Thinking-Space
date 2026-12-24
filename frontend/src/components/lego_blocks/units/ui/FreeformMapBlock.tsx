import { useMemo, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import type { FreeformMapBoxBlock } from '@/components/lego_blocks/hooks/units/useFreeformSizesBlock'
import { freeformMapOutlineBlock, type FreeformViewBlock } from '@/services/lego_blocks/units/freeformCanvasViewBlock'

/** The freeform canvas's map: the whole board shrunk into the corner, the visible area outlined. A press or a drag moves the board there. */
export function FreeformMapBlock({ boxes, side, visible, view, scale, onMoveTo }: {
  boxes: FreeformMapBoxBlock[]
  /** The square the board stands in, and how large it is drawn here. */
  side: number
  scale: number
  visible: { w: number; h: number }
  view: FreeformViewBlock
  /** This point of the square is to be in the middle. */
  onMoveTo: (x: number, y: number) => void
}) {
  const heldBy = useRef<number | null>(null)
  const moveToPointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    onMoveTo((e.clientX - r.left) / scale, (e.clientY - r.top) / scale)
  }
  // The boxes change only when the board does, not on every move.
  const drawnBoxes = useMemo(() => boxes.map((b, i) => (
    <div
      key={i}
      className="absolute"
      style={{ left: b.x * scale, top: b.y * scale, width: Math.max(1, b.w * scale), height: Math.max(1, b.h * scale), background: b.color }}
    />
  )), [boxes, scale])
  return (
    <div
      role="presentation"
      title="The whole board. Click or drag to move."
      onPointerDown={(e) => { heldBy.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); moveToPointer(e) }}
      onPointerMove={(e) => { if (heldBy.current === e.pointerId) moveToPointer(e) }}
      onPointerUp={() => { heldBy.current = null }}
      onPointerCancel={() => { heldBy.current = null }}
      className="relative"
      style={{ width: side * scale, height: side * scale }}
    >
      {drawnBoxes}
      <div className="absolute rounded-[2px] border border-foreground/65 bg-foreground/5" style={freeformMapOutlineBlock(view, side, visible, scale)} />
    </div>
  )
}
