// Lays its content over the whole of a workspace's pane, edge to edge, for a
// page that is not the usual titled column: a board, a list with what is read
// beside it. It goes through a portal to the pane (`data-workspace-pane`, set
// by WorkspaceShellBlock), so the pane's padding and its own scrolling stay out
// of the way, and nothing between the pane and this block (a card, a slide-in
// wrapper) can change where it sits.
import { useLayoutEffect, useRef, useState, type HTMLAttributes, type ReactNode, type Ref } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'

export default function WorkspacePaneFillBlock({ fillRef, className, children, ...rest }: HTMLAttributes<HTMLDivElement> & {
  fillRef?: Ref<HTMLDivElement>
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
      {...rest}
      ref={fillRef}
      data-ltm-corner-paper={pane ? 'page' : undefined}
      className={cn(
        'flex bg-sheet',
        // Outside a workspace pane it is a tall panel in the page. In one it lies over the bar of a page that was
        // scrolled when this one opened (z-index 20, themes/page-bar.css): under it, its way back was hidden.
        pane ? 'absolute inset-0 z-[21]' : 'h-[calc(100vh-7rem)] min-h-[640px] overflow-hidden rounded-panel',
        className,
      )}
    >
      {children}
    </div>
  )

  return (
    <>
      <span ref={anchorRef} hidden />
      {looked && (pane ? createPortal(page, pane) : page)}
    </>
  )
}
