import { useMemo, type ReactNode } from 'react'
import { SheetFrameBlock } from '@/components/lego_blocks/units/SheetFrameBlock'
import { PagePanelContextBlock } from '@/components/lego_blocks/hooks/usePagePanelBlock'
import { useTabLayoutBlock } from '@/components/lego_blocks/hooks/useTabLayoutBlock'

/**
 * A whole page, slid in from the right over the page it was opened from: the same page component the
 * full view uses (one built on BoardPageBlock), not a second version of it. The page's own bar becomes
 * the panel's: its back arrow gives way to "Open full page" and Close. On a phone it covers the screen
 * and has the back arrow again.
 *
 * Esc and a click outside close it. What is typed in the page must save itself as the page goes away
 * (useTabDraftBlock, or a save when the field is left), as it must when a person leaves the full page.
 */
export function PagePanelBlock({ label, panelKey, width = 1080, onClose, onBack = null, backLabel = 'Back', onOpenFull = null, children }: {
  /** What is open, for a screen reader. */
  label: string
  /** Names where the dragged width is remembered. */
  panelKey: string
  width?: number
  onClose: () => void
  /** When this page was opened from another one in the panel: back to that one. */
  onBack?: (() => void) | null
  backLabel?: string
  onOpenFull?: (() => void) | null
  children: ReactNode
}) {
  const { isPhone } = useTabLayoutBlock()
  const place = useMemo(() => ({ onClose, onBack, backLabel, onOpenFull, isPhone }), [onClose, onBack, backLabel, onOpenFull, isPhone])
  return (
    <SheetFrameBlock
      sheetKey={`page-panel:${panelKey}`}
      defaultWidth={width}
      minWidth={420}
      onClose={onClose}
      ariaLabel={label}
      className="max-sm:!w-full max-sm:border-l-0"
    >
      {/* The page lays itself over this as it does over a workspace's pane (WorkspacePaneFillBlock). */}
      <div data-workspace-pane="" className="relative min-h-0 flex-1 overflow-auto">
        <PagePanelContextBlock.Provider value={place}>{children}</PagePanelContextBlock.Provider>
      </div>
    </SheetFrameBlock>
  )
}
