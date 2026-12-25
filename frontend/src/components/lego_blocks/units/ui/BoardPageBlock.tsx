// A record whose board is the page, as a Freeform board is: one slim bar that
// never moves (back, what the board is, the things that change its state) and
// the board under it, filling the rest. Actions go in the bar; content goes on
// the board.
import type { ReactNode, Ref } from 'react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import WorkspacePaneFillBlock from '@/components/lego_blocks/units/ui/WorkspacePaneFillBlock'
import { cn } from '@/lib/utils'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { SheetCloseButtonBlock } from '@/components/lego_blocks/units/SheetFrameBlock'
import { usePageOverPageBlock } from '@/components/lego_blocks/hooks/units/usePlaceScrollBlock'
import { usePagePanelBlock } from '@/components/lego_blocks/hooks/usePagePanelBlock'

export default function BoardPageBlock({
  shellRef,
  canvas,
  onBack,
  backLabel,
  mark,
  title,
  actions,
  notice,
  children,
}: {
  /** For the page's own ref (time spent on the record is filed by it). */
  shellRef?: Ref<HTMLDivElement>
  /** The board is a pan-and-zoom canvas (desktop app); otherwise it scrolls. */
  canvas: boolean
  /** Null where the board is a page of its own, with nothing to go back to. */
  onBack: (() => void) | null
  backLabel: string
  /** A small mark before the title: a logo, an initial. */
  mark?: ReactNode
  title: string
  /** The bar's right side: what changes the record's state. */
  actions?: ReactNode
  /** One line under the bar when something needs saying (a failed save). */
  notice?: ReactNode
  children: ReactNode
}) {
  // In the side panel (PagePanelBlock) going back is the panel's: it closes, or steps back inside it.
  const panel = usePagePanelBlock()
  usePageOverPageBlock(panel ? null : title, onBack)
  const back = panel ? panel.onBack ?? (panel.isPhone ? panel.onClose : null) : onBack
  return (
    <WorkspacePaneFillBlock fillRef={shellRef} className={cn('flex-col', !panel && 'ltm-page-push-in')}>
      {/* On a phone the actions stand on a row of their own, moved sideways when they do not fit */}
      <div className="flex min-h-12 shrink-0 items-center gap-2.5 border-b-[0.5px] border-black/10 px-3 dark:border-white/10 max-sm:flex-wrap max-sm:gap-y-0">
        {back && <IconButtonBlock size="sm" icon={APP_ICONS.back} label={panel ? panel.backLabel : backLabel} onClick={back} />}
        {mark}
        <div className="min-w-0 flex-1 truncate text-reading max-sm:py-3 font-semibold tracking-tight first-letter:uppercase" title={title}>{title}</div>
        {actions && <div className="flex shrink-0 items-center gap-2 max-sm:w-full max-sm:overflow-x-auto max-sm:pb-2 max-sm:[&>*]:shrink-0">{actions}</div>}
        {panel && !panel.isPhone && (
          <div className="flex shrink-0 items-center gap-1">
            {panel.onOpenFull && <IconButtonBlock size="sm" icon={APP_ICONS.expand} label="Open full page" onClick={panel.onOpenFull} />}
            <SheetCloseButtonBlock onClose={panel.onClose} />
          </div>
        )}
      </div>
      {notice && <div className="shrink-0 border-b-[0.5px] border-black/10 px-4 py-1.5 text-label dark:border-white/10">{notice}</div>}
      <div className={cn('min-h-0 flex-1', !canvas && 'overflow-auto px-5 py-5')}>{children}</div>
    </WorkspacePaneFillBlock>
  )
}
