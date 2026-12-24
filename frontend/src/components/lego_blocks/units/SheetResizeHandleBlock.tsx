import type { PointerEvent as ReactPointerEvent } from 'react'
import { useNativeChromeImmersionBlock } from '@/components/lego_blocks/hooks/shared/useNativeChromeImmersionBlock'
import { cn } from '@/lib/utils'

/**
 * The grab strip on a slide-over's left edge; pair with useResizableSheetBlock.
 * Fixed to the window at the sheet's edge, so it works whether or not the
 * sheet itself scrolls. Hidden on phones, where sheets are full width.
 * On iPhone the sheet is a full screen (`data-ltm-sheet` in themes/touch.css), so
 * while this is mounted it holds the immersion lease: the native dock and top
 * veil hide rather than float over the sheet's header and footer.
 */
export default function SheetResizeHandleBlock({ width, onPointerDown, onDoubleClick, resizing, inPane = false, edge = 'left' }: {
  width: number
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void
  onDoubleClick: () => void
  resizing: boolean
  /** At the left edge of a pane within the page (ResizablePaneBlock), not of a sheet over the window. */
  inPane?: boolean
  /** `right` for a list at the left of a page; give useResizableSheetBlock the same. */
  edge?: 'left' | 'right'
}) {
  const doubleClick = edge === 'right' ? 'for the usual width' : 'to widen'
  useNativeChromeImmersionBlock(!inPane && typeof document !== 'undefined' && document.documentElement.getAttribute('data-ltm-ios-phone') === 'true')
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={`Resize panel (double-click ${doubleClick})`}
      title={`Drag to resize · double-click ${doubleClick}`}
      onPointerDown={onPointerDown}
      onDoubleClick={onDoubleClick}
      style={inPane ? undefined : { right: width - 4 }}
      className={cn(
        'inset-y-0 hidden w-2 cursor-col-resize sm:block',
        inPane ? cn('absolute z-20', edge === 'right' ? 'right-0 translate-x-1/2' : 'left-0 -translate-x-1/2') : 'fixed z-[200]',
        'after:absolute after:inset-y-0 after:left-1/2 after:w-px after:-translate-x-1/2 after:transition-colors hover:after:bg-info-vivid/60',
        resizing && 'after:bg-info-vivid/80',
      )}
    />
  )
}
