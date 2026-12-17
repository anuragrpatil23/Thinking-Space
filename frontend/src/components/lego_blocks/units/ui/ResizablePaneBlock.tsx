import type { ReactNode } from 'react'
import { useResizableSheetBlock } from '@/components/lego_blocks/hooks/useResizableSheetBlock'
import SheetResizeHandleBlock from '@/components/lego_blocks/units/SheetResizeHandleBlock'

const MIN_WIDTH = 320
/** What stays for the sidebar and the page beside it, however wide the pane is dragged. */
const LEAVES = 620

/**
 * A column at the right of a workspace whose width is the reader's: drag its
 * left edge, or double-click the edge for as wide as it goes and back. It goes
 * in the frame's `inspector` slot. Panes with the same `paneId` share a width,
 * which each device remembers.
 */
export function ResizablePaneBlock({ paneId, label, defaultWidth = 420, children }: {
  paneId: string
  /** Names the column for a screen reader. */
  label: string
  defaultWidth?: number
  children: ReactNode
}) {
  const { width, handle } = useResizableSheetBlock(paneId, defaultWidth, { minWidth: MIN_WIDTH })
  return (
    <aside
      aria-label={label}
      data-resizable-pane
      style={{ width, maxWidth: `max(${MIN_WIDTH}px, calc(100% - ${LEAVES}px))` }}
      className="ltm-animate-fade-in relative flex h-full shrink-0 flex-col border-l-[0.5px] border-black/10 bg-sheet dark:border-white/10"
    >
      <SheetResizeHandleBlock inPane {...handle} />
      {children}
    </aside>
  )
}
