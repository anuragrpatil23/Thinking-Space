// A record whose board is the page, as a Freeform board is: one slim bar that
// never moves (back, what the board is, the things that change its state) and
// the board under it, filling the rest. Actions go in the bar; content goes on
// the board.
import type { ReactNode, Ref } from 'react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import WorkspacePaneFillBlock from '@/components/lego_blocks/units/ui/WorkspacePaneFillBlock'
import { cn } from '@/lib/utils'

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
  return (
    <WorkspacePaneFillBlock fillRef={shellRef} className="ltm-page-push-in flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2.5 border-b-[0.5px] border-black/10 bg-sheet px-3 dark:border-white/10">
{onBack && (
        <button
          type="button"
          onClick={onBack}
          title={backLabel}
          aria-label={backLabel}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-border/70 hover:text-foreground/90"
        >
          <APP_ICONS.back className="h-4 w-4" />
        </button>
        )}
        {mark}
        <div className="min-w-0 flex-1 truncate text-reading font-semibold tracking-tight first-letter:uppercase" title={title}>{title}</div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
      {notice && <div className="shrink-0 border-b-[0.5px] border-black/10 px-4 py-1.5 text-label dark:border-white/10">{notice}</div>}
      <div className={cn('min-h-0 flex-1', !canvas && 'overflow-auto px-5 py-5')}>{children}</div>
    </WorkspacePaneFillBlock>
  )
}
