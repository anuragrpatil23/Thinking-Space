// The ‹ › pair in the top chrome: back / forward through the active tab's history
// (useWorkspaceTabHistoryBlock). A disabled arrow stays visible so the pair never
// shifts the chrome around as history fills in.
// In a personal tab that keeps its place, « follows them: straight to the tab's start.
// It comes last so that ‹ › stay where they are when it is there and when it is not.

import { memo } from 'react'
import { ChevronLeft, ChevronRight, ChevronsLeft } from 'lucide-react'
import { Button } from '@/components/lego_blocks/units/ui/button'

export interface NavigationHistoryButtonsBlockProps {
  canGoBack: boolean
  canGoForward: boolean
  onBack: () => void
  onForward: () => void
  /** The page on screen has a start to go to; without one there is no «. */
  hasStart: boolean
  canGoToStart: boolean
  onStart: () => void
  isMac: boolean
}

// One pill holding the arrows, with the same fill as the sidebar toggles it sits beside
// (`ltm-sidebar-chrome-toggle`: the panel surface on the desktop app), so the left of the top
// chrome reads as one row of controls. A disabled arrow fades; the pill stays.
const PILL_CLASS = 'ltm-sidebar-chrome-toggle inline-flex h-8 shrink-0 items-center rounded-full border border-border/60 bg-background/85 px-0.5'

export default memo(function NavigationHistoryButtonsBlock({
  canGoBack,
  canGoForward,
  onBack,
  onForward,
  hasStart,
  canGoToStart,
  onStart,
  isMac,
}: NavigationHistoryButtonsBlockProps) {
  const mod = isMac ? '⌘' : 'Ctrl+'
  return (
    <div
      className={PILL_CLASS}
      data-ltm-nav-history=""
    >
      <Button
        type="button"
        size="sm"
        square
        onClick={onBack}
        disabled={!canGoBack}
        aria-label="Back"
        title={`Back (${mod}[)`}
      >
        <ChevronLeft />
      </Button>
      <Button
        type="button"
        size="sm"
        square
        onClick={onForward}
        disabled={!canGoForward}
        aria-label="Forward"
        title={`Forward (${mod}])`}
      >
        <ChevronRight />
      </Button>
      {hasStart && (
        <Button
          type="button"
          size="sm"
          square
          onClick={onStart}
          disabled={!canGoToStart}
          aria-label="Go to the tab's start"
          title={`Go to the tab's start (${isMac ? '⌥⌘[' : 'Ctrl+Alt+['})`}
        >
          <ChevronsLeft />
        </Button>
      )}
    </div>
  )
})
