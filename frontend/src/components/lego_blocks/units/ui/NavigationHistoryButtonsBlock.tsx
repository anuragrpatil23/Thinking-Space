// The ‹ › pair in the top chrome: back / forward through the active tab's history
// (useWorkspaceTabHistoryBlock). A disabled arrow stays visible so the pair never
// shifts the chrome around as history fills in. A right-click on Back, or a finger held on it,
// opens the places it would step through, as in a browser.

import { HoldActionsBlock } from '@/components/lego_blocks/units/ui/HoldActionsBlock'
import { memo, useCallback, useState, type MouseEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import ContextMenuBlock, { type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { useHoldForMenuBlock } from '@/components/lego_blocks/hooks/units/useHoldForMenuBlock'

export interface NavigationHistoryButtonsBlockProps {
  canGoBack: boolean
  canGoForward: boolean
  onBack: () => void
  onForward: () => void
  /** The menu on Back, asked as it opens; with nothing in it none opens. */
  getBackMenu: () => ContextMenuEntryBlock[]
  isMac: boolean
}

// One pill holding both arrows, with the same fill as the sidebar toggles it sits beside
// (`ltm-sidebar-chrome-toggle`: the panel surface on the desktop app), so the left of the top
// chrome reads as one row of controls. A disabled arrow fades; the pill stays.
const PILL_CLASS = 'ltm-sidebar-chrome-toggle inline-flex h-8 shrink-0 items-center rounded-full border border-border/60 bg-background/85 px-0.5'

export default memo(function NavigationHistoryButtonsBlock({
  canGoBack,
  canGoForward,
  onBack,
  onForward,
  getBackMenu,
  isMac,
}: NavigationHistoryButtonsBlockProps) {
  const mod = isMac ? '⌘' : 'Ctrl+'
  const [menu, setMenu] = useState<{ entries: ContextMenuEntryBlock[]; at: { x: number; y: number } } | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])
  const hold = useHoldForMenuBlock()
  const openMenu = (event: MouseEvent<HTMLElement>) => {
    event.preventDefault()
    const entries = getBackMenu()
    const box = event.currentTarget.getBoundingClientRect()
    if (entries.length > 0) setMenu({ entries, at: { x: box.left, y: box.bottom + 6 } })
  }
  return (
    <div
      className={PILL_CLASS}
      data-ltm-nav-history=""
    >
      {/* Around the button: one that is off hears no right-click, and a tab opened deep inside still has a start. */}
      <span className="inline-flex" onContextMenu={openMenu} {...hold}>
        <Button
          type="button"
          size="sm"
          square
          onClick={onBack}
          disabled={!canGoBack}
          className="disabled:pointer-events-none"
          aria-label="Back"
          title={`Back (${mod}[). Right-click for the places before this one`}
        >
          <ChevronLeft />
        </Button>
        <HoldActionsBlock of="Back, the places before this one" />
      </span>
      {menu && <ContextMenuBlock entries={menu.entries} position={menu.at} onClose={closeMenu} />}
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
    </div>
  )
})
