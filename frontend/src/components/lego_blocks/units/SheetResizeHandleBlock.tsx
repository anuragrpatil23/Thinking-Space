import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react'
import { useNativeChromeImmersionBlock } from '@/components/lego_blocks/hooks/shared/useNativeChromeImmersionBlock'
import { cn } from '@/lib/utils'

/**
 * The grab strip on a slide-over's left edge; pair with useResizableSheetBlock.
 * Fixed to the window at the sheet's edge, so it works whether or not the
 * sheet itself scrolls. Hidden on phones, where sheets are full width.
 * While this is mounted it holds the immersion lease, on iPhone (where the sheet is a
 * full screen, `data-ltm-sheet` in themes/touch.css) and on iPad: the native bars and
 * veil hide rather than lie over the sheet's header, its Close button and its footer.
 * Draw it after what the sheet holds: Tab comes to the edge last.
 */
export default function SheetResizeHandleBlock({ width, onPointerDown, onKeyDown, onDoubleClick, resizing, inPane = false, edge = 'left' }: {
  width: number
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void
  onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => void
  onDoubleClick: () => void
  resizing: boolean
  /** At the left edge of a pane within the page (ResizablePaneBlock), not of a sheet over the window. */
  inPane?: boolean
  /** `right` for a list at the left of a page; give useResizableSheetBlock the same. */
  edge?: 'left' | 'right'
}) {
  const doubleClick = edge === 'right' ? 'for the usual width' : 'to widen'
  useNativeChromeImmersionBlock(!inPane)
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-valuenow={width}
      tabIndex={0}
      aria-label={`Resize panel (double-click ${doubleClick})`}
      title={`Drag to resize · double-click ${doubleClick}`}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      onDoubleClick={onDoubleClick}
      style={inPane ? undefined : { right: width - 4 }}
      className={cn(
        'inset-y-0 hidden w-2 cursor-col-resize touch-none sm:block [@media(pointer:coarse)]:w-5',
        inPane ? cn('absolute z-20', edge === 'right' ? 'right-0 translate-x-1/2' : 'left-0 -translate-x-1/2') : 'fixed z-[200]',
        'after:absolute after:inset-y-0 after:left-1/2 after:w-px after:-translate-x-1/2 after:transition-colors hover:after:bg-info-vivid/60',
        // The ring would be as tall as the page: the line itself shows where the focus is.
        'outline-none focus-visible:after:w-[3px] focus-visible:after:bg-[hsl(var(--ring))]',
        resizing && 'after:bg-info-vivid/80',
      )}
    />
  )
}
