import type { MutableRefObject, ReactNode, UIEventHandler } from 'react'

import type { useHeaderPeekBlock } from '@/components/lego_blocks/hooks/shared/useHeaderPeekBlock'
import type { useNoteFindBarBlock } from '@/components/lego_blocks/hooks/shared/useNoteFindBarBlock'
import NoteFindBarBlock from '@/components/lego_blocks/units/NoteFindBarBlock'
import { cn } from '@/lib/utils'

/** What an open text file or drawing lies in: the paper and its edges, the whole window when it is asked for, the find bar over it, and its scroller. */
export default function DocumentPaneFrameBlock({
  surfaceRef, scrollRef, onScroll, find, pendingFullRender, headerPeek, peeks, isEditing, isFullScreen, isElectronSurface, isIosPhone,
  runsToEdges, besideSidebar, ownScroller, isCanvas, className, beside, children,
}: {
  surfaceRef: MutableRefObject<HTMLDivElement | null>
  scrollRef: MutableRefObject<HTMLDivElement | null>
  onScroll: UIEventHandler<HTMLDivElement>
  find: ReturnType<typeof useNoteFindBarBlock>
  /** The end of a long text is still to come, so "no matches" cannot be said yet. */
  pendingFullRender: boolean
  headerPeek: ReturnType<typeof useHeaderPeekBlock>
  /** The header is away for good, and comes at the top edge. */
  peeks: boolean
  isEditing: boolean
  isFullScreen: boolean
  isElectronSurface: boolean
  isIosPhone: boolean
  /** An HTML page on screen, which has a background of its own. */
  runsToEdges: boolean
  besideSidebar: boolean
  /** A drawing or an HTML page being looked at scrolls inside itself. */
  ownScroller: boolean
  isCanvas: boolean
  className?: string
  /** Beside the scroller, so that it does not move with the text. */
  beside: ReactNode
  children: ReactNode
}) {
  return (
    <div
      ref={surfaceRef}
      className={cn(
        // ts-md-viewer-root: a stable hook for surface-level padding
        // overrides from styles/reading.css.
        'ts-md-viewer-root flex min-h-0 flex-col bg-paper',
        isFullScreen ? 'fixed inset-0 z-[70]' : 'h-full',
        // An HTML page has its own background, so the gutter that is
        // invisible around a white note frames it in white. The page runs to
        // the pane's edges instead (the pane clips its rounded corners) and
        // the header alone keeps the inset.
        runsToEdges ? (besideSidebar ? 'py-0 pl-2 pr-0' : 'p-0') : isIosPhone ? 'px-2 pb-2 pt-0' /* the header right under the status bar, as a navigation bar */ : 'p-2',
        className,
      )}
      data-prevent-sheet-escape={isEditing ? 'true' : undefined}
      data-ltm-corner-paper={runsToEdges || isFullScreen ? undefined : 'note' /* themes/page-corners.css */}
    >
      {/* Room for the window's own buttons, and a handle to move it by. */}
      {isFullScreen && <div aria-hidden="true" className={cn('shrink-0', isElectronSurface ? 'h-7 [-webkit-app-region:drag]' : 'h-[var(--ltm-safe-top,0px)]')} />}
      <div className="relative min-h-0 flex-1">
        {peeks && !headerPeek.peeking && (
          <div aria-hidden="true" className="absolute inset-x-0 top-0 z-50 h-2" {...headerPeek.zoneProps} />
        )}
        {find.findBarOpen && (
          <div className={cn('pointer-events-none absolute z-50 flex justify-end', isIosPhone ? 'inset-x-2' : 'inset-x-4')} style={{ top: find.findBarTop }}>
            <NoteFindBarBlock
              className="pointer-events-auto max-w-full"
              value={find.findText ?? find.searchWords.join(' ')}
              onChange={find.setFindText}
              count={find.findQuery ? (find.findMatches?.count || (pendingFullRender ? null : find.findMatches?.count ?? null)) : 0}
              current={find.findMatches?.current ?? -1}
              emptyLabel={find.findText === null ? 'not in the text' : 'no matches'}
              onStep={find.stepFind}
              onClose={find.closeFind}
              focusKey={find.findFocusKey}
            />
          </div>
        )}
        <div
          ref={scrollRef}
          onScroll={onScroll}
          className={cn(
            'relative h-full min-h-0 p-0',
            // overflow-x must be pinned: overflow-y-auto alone computes
            // overflow-x from visible to auto, making the pane horizontally
            // pannable on iOS (elastic "website wiggle") the moment any
            // content overflows by a pixel. touch-action pan-y drops
            // horizontal touch pans at this level entirely; inner scrollers
            // (code blocks, tables, CM6) still pan-x fine: touch-action on
            // an ancestor above the scroller doesn't constrain it.
            // An HTML page is its own scroller (like the Excalidraw canvas):
            // letting this pane scroll too stacks a second scrollbar on it.
            // The scroll bar's room is kept free, or the text moves sideways when typing makes it long enough for a bar.
            // Bars that lie over the text (a trackpad's, a phone's) take no room, and none is kept.
            ownScroller ? 'flex flex-col overflow-hidden' : (isCanvas ? 'overflow-hidden' : 'overflow-y-auto overflow-x-hidden [scrollbar-gutter:stable] [touch-action:pan-y]'),
          )}
        >
          {children}
        </div>
        {beside}
      </div>
    </div>
  )
}
