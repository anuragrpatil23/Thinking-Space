// The ‹ › pair in the top chrome: back / forward through the active tab's history
// (useWorkspaceTabHistoryBlock). A disabled arrow stays visible so the pair never
// shifts the chrome around as history fills in.

import { ChevronLeft, ChevronRight } from 'lucide-react'

export interface NavigationHistoryButtonsBlockProps {
  canGoBack: boolean
  canGoForward: boolean
  onBack: () => void
  onForward: () => void
  isMac: boolean
}

// One pill holding both arrows, with the same fill as the sidebar toggles it sits beside
// (`ltm-sidebar-chrome-toggle`: the panel surface on the desktop app), so the left of the top
// chrome reads as one row of controls. A disabled arrow fades; the pill stays.
const PILL_CLASS = 'ltm-sidebar-chrome-toggle inline-flex h-8 shrink-0 items-center rounded-full border border-border/60 bg-background/85 px-0.5'
const ARROW_CLASS = 'ltm-motion-fast inline-flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground disabled:cursor-default disabled:opacity-35 disabled:hover:text-muted-foreground'

export default function NavigationHistoryButtonsBlock({
  canGoBack,
  canGoForward,
  onBack,
  onForward,
  isMac,
}: NavigationHistoryButtonsBlockProps) {
  const mod = isMac ? '⌘' : 'Ctrl+'
  return (
    <div
      className={PILL_CLASS}
      data-ltm-nav-history=""
    >
      <button
        type="button"
        onClick={onBack}
        disabled={!canGoBack}
        className={ARROW_CLASS}
        aria-label="Back"
        title={`Back (${mod}[)`}
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={onForward}
        disabled={!canGoForward}
        className={ARROW_CLASS}
        aria-label="Forward"
        title={`Forward (${mod}])`}
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  )
}
