// A record whose board is the page, as a Freeform board is: one slim bar that
// never moves (back, what the board is, the things that change its state) and
// the board under it, filling the rest. Actions go in the bar; content goes on
// the board.
//
// The page lays itself over the workspace's pane (`data-workspace-pane`, set by
// WorkspaceShellBlock), edge to edge, through a portal: the pane's padding
// and its own scrolling stay out of the way, and nothing between the pane and
// this block (a card, a slide-in wrapper) can change where it sits.
import { useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft } from 'lucide-react'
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
  const anchorRef = useRef<HTMLSpanElement | null>(null)
  const [pane, setPane] = useState<HTMLElement | null>(null)
  const [looked, setLooked] = useState(false)
  useLayoutEffect(() => {
    setPane(anchorRef.current?.closest<HTMLElement>('[data-workspace-pane]') ?? null)
    setLooked(true)
  }, [])

  const page = (
    <div
      ref={shellRef}
      className={cn(
        'ltm-page-push-in flex flex-col bg-white dark:bg-zinc-950',
        // Outside a workspace pane it is a tall panel in the page.
        pane ? 'absolute inset-0 z-10' : 'h-[calc(100vh-7rem)] min-h-[640px] overflow-hidden rounded-xl',
      )}
    >
      <div className="flex h-12 shrink-0 items-center gap-2.5 border-b-[0.5px] border-black/10 bg-white px-3 dark:border-white/10 dark:bg-zinc-950">
{onBack && (
        <button
          type="button"
          onClick={onBack}
          title={backLabel}
          aria-label={backLabel}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-200/70 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        )}
        {mark}
        <div className="min-w-0 flex-1 truncate text-[14px] font-semibold tracking-tight first-letter:uppercase" title={title}>{title}</div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
      {notice && <div className="shrink-0 border-b-[0.5px] border-black/10 px-4 py-1.5 text-[12px] dark:border-white/10">{notice}</div>}
      <div className={cn('min-h-0 flex-1', !canvas && 'overflow-auto px-5 py-5')}>{children}</div>
    </div>
  )

  return (
    <>
      <span ref={anchorRef} hidden />
      {looked && (pane ? createPortal(page, pane) : page)}
    </>
  )
}
