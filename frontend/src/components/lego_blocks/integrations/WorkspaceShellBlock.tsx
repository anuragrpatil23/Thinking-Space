import type { HTMLAttributes, ReactNode, Ref } from 'react'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { SteppedIntoContext } from '@/components/lego_blocks/hooks/units/usePageBarHeadingBlock'
import { MadeOfPapersProviderBlock } from '@/components/lego_blocks/integrations/MadeOfPapersProviderBlock'
import { usePageGroundBlock } from '@/components/lego_blocks/hooks/units/usePageGroundBlock'
import { PageOpenedContext, usePhoneStepScrollBlock } from '@/components/lego_blocks/hooks/units/usePlaceScrollBlock'
import { useSidebarWidthBlock } from '@/components/lego_blocks/hooks/useSidebarWidthBlock'
import type { WorkspaceShellStateBlock } from '@/components/lego_blocks/hooks/useWorkspaceShellBlock'
import SheetResizeHandleBlock from '@/components/lego_blocks/units/SheetResizeHandleBlock'
import RouteActivityProviderBlock from '@/components/lego_blocks/units/RouteActivityProviderBlock'
import { cn } from '@/lib/utils'

// The frame of a workspace tab: a sidebar column on the left that folds away,
// and the page beside it. F9 and every personal tab are drawn in this one
// frame, so a tab's sidebar is the same width (the person's to drag), folds the same way and behaves
// the same on the iPhone wherever you are.
//
// Its behaviour comes from useWorkspaceShellBlock; this draws it.

/** A page's margins on the soft grey ground. White panels go on top of it. */
const PAGE_MARGINS = 'px-7 py-6'

/** A sidebar that is shown steps in from its edge; one put away is gone at once, with its room (the explorer's too). */
export const SIDEBAR_COMES_IN_CLASS_BLOCK = 'transition-[transform,opacity] duration-200 ease-out'
export const SIDEBAR_AWAY_CLASS_BLOCK = '-translate-x-3.5 opacity-0'

export function WorkspaceShellBlock({
  tab,
  shell,
  sidebar,
  sidebarFooter,
  isFooterOnPhone = false,
  isSidebarWide = false,
  inspector,
  shellRef,
  paneClassName = PAGE_MARGINS,
  paneGround,
  paneProps,
  children,
}: {
  /** The personal tab it is the frame of: the papers it shows are in that tab's folders. */
  tab?: string
  shell: WorkspaceShellStateBlock
  /** The sidebar's content (a WorkspaceSidebarBlock, given `shell.phoneListMode`). */
  sidebar: ReactNode
  /** Pinned under the sidebar on desktop: how fresh the data is, a sync button. */
  sidebarFooter?: ReactNode
  /** It also ends the iPhone's list. */
  isFooterOnPhone?: boolean
  /** For a sidebar that is read (titles, questions), not a list of names. */
  isSidebarWide?: boolean
  /** A column at the right, beside the page, for what is selected on it (an InspectorPanelBlock). Null when nothing is. */
  inspector?: ReactNode
  shellRef?: Ref<HTMLDivElement>
  /** The page pane's margins and layout, never its colour: that is `paneGround`. */
  paneClassName?: string
  /** What the pane is painted with: the soft grey unless told, '' for the frame's own page. */
  paneGround?: string
  paneProps?: HTMLAttributes<HTMLDivElement> & Record<`data-${string}`, string>
  children: ReactNode
}) {
  const { phoneListMode, phoneDetailMode, collapsed, pages } = shell
  const scroll = usePhoneStepScrollBlock(phoneListMode, phoneDetailMode, pages?.pane)
  // The iPhone's list lies over a page that stays loaded. Not told so, F9's Feed under it kept the whole screen: a dark
  // dock, a white clock, and the list pushed up under it (2026-12-25).
  const isPageInFront = useRouteActivityBlock() && !phoneListMode
  const pageGround = usePageGroundBlock('bg-ground')
  const ground = paneGround ?? pageGround
  const width = isSidebarWide ? 'w-[var(--sidebar-width-wide,300px)]' : 'w-[var(--sidebar-width,220px)]'
  const own = useSidebarWidthBlock(isSidebarWide)
  const isColumn = !phoneListMode && !collapsed
  return (
    <div ref={shellRef} className="ltm-workspace-shell flex h-full min-h-0 w-full">
      {/* On iPhone, the desktop collapse state is ignored — list/detail mode
          is the sole authority. Sidebar always shows in list mode. */}
      {!phoneDetailMode && (
        <div
          data-resizable-pane
          style={isColumn ? own.style : undefined}
          // The page beside it takes its new width at once, so its lines break anew once, not on every frame
          className={phoneListMode ? 'flex min-w-0 flex-1' : cn('relative flex shrink-0', collapsed ? 'w-0' : width)}
        >
          <aside className="min-w-0 flex-1 overflow-hidden" aria-hidden={!phoneListMode && collapsed}>
            <div className={cn('flex h-full flex-col', phoneListMode || isColumn ? 'w-full' : width, !phoneListMode && cn(SIDEBAR_COMES_IN_CLASS_BLOCK, collapsed && SIDEBAR_AWAY_CLASS_BLOCK, 'ltm-window-part border-r border-border/60'))}>
              <div ref={scroll.list} onScroll={scroll.onListScroll} className={cn(
                'min-h-0 flex-1 overflow-y-auto px-3 py-4',
                // `overscroll-none`: WebKit rubber-bands a pane on a wheel gesture even when
                // its content fits, and the sidebar then reads as a scrolling web page.
                phoneListMode ? 'w-full bg-background overscroll-contain' : 'ltm-sidebar-ground bg-background/40 px-2.5 overscroll-none',
                // The native dock floats over the web view (64pt above the home
                // indicator) — nothing reserves room for it, so the last row sat
                // under it with no way to scroll clear.
                // No padding of its own: the large-title bar spans edge to edge and
                // the list cards inset themselves.
                phoneListMode && 'px-0 pt-0 pb-[calc(var(--ltm-safe-bottom,0px)+5.5rem)]',
                !phoneListMode && collapsed && 'pointer-events-none',
              )}>
                {sidebar}
                {phoneListMode && isFooterOnPhone && sidebarFooter}
              </div>
              {!phoneListMode && sidebarFooter && <div className="ltm-sidebar-ground bg-background/40">{sidebarFooter}</div>}
            </div>
          </aside>
          {isColumn && <SheetResizeHandleBlock inPane edge="right" {...own.handle} />}
        </div>
      )}

      {/* The paint is on a box that neither clips nor scrolls: it is round in the frame's corners (themes/page-corners.css).
          data-workspace-pane: a board that is the whole page (BoardPageBlock) lays itself over this pane, edge to edge. */}
      <div data-ltm-corner-paper={inspector ? 'none' : 'page'} className={cn('min-w-0', ground, phoneListMode ? 'hidden' : 'flex flex-1')}>
        <div ref={scroll.page} data-workspace-pane="" {...pages?.presses} {...paneProps} className={cn('relative min-w-0 flex-1 overflow-auto', paneClassName)}>
          <RouteActivityProviderBlock active={isPageInFront}>
            <PageOpenedContext.Provider value={pages?.opened ?? null}>
              <SteppedIntoContext.Provider value={phoneDetailMode}><MadeOfPapersProviderBlock tab={tab}>{children}</MadeOfPapersProviderBlock></SteppedIntoContext.Provider>
            </PageOpenedContext.Provider>
          </RouteActivityProviderBlock>
        </div>
      </div>
      {!phoneListMode && inspector}
    </div>
  )
}
