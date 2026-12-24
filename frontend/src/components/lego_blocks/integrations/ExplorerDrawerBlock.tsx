import type { ReactNode } from 'react'
import { PanelLeftClose } from 'lucide-react'
import { useSwipeAwayBlock } from '@/components/lego_blocks/hooks/shared/useDrawerSwipeBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { FILES_PLACE_NAME_BLOCK } from '@/services/lego_blocks/units/appNameBlock'

/** The explorer over the page, for a window with no room beside it. A press outside or a swipe to the left closes it. */
export default function ExplorerDrawerBlock({ onClose, footer, children }: {
  onClose: () => void
  footer: ReactNode
  children: ReactNode
}) {
  const swipeAway = useSwipeAwayBlock(onClose)
  return (
    <>
      <div className="ltm-scrim fixed inset-0 z-40" onClick={onClose} />
      <aside
        className="ltm-mobile-drawer ltm-shell-mobile-drawer ltm-shell-drawer-surface ltm-shell-motion-drawer fixed inset-y-0 left-0 z-50 flex flex-col"
        {...swipeAway}
      >
        <div className="ltm-shell-segment-header ltm-thinking-space-explorer-chrome flex h-11 shrink-0 items-center justify-between px-2">
          <span className="px-2 text-label leading-4 font-semibold text-muted-foreground">
            {FILES_PLACE_NAME_BLOCK}
          </span>
          <Button square onClick={onClose} title="Close sidebar">
            <PanelLeftClose />
          </Button>
        </div>
        <div className="min-h-0 flex-1">{children}</div>
        {footer}
      </aside>
    </>
  )
}
