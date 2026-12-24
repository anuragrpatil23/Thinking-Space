import type { useExplorerWidthBlock } from '@/components/lego_blocks/hooks/shared/useExplorerWidthBlock'
import { cn } from '@/lib/utils'

/** The edge between the explorer and the page, dragged to give one of them more room. */
export default function ExplorerResizeEdgeBlock({ handlers, resizing, gripAlwaysShown }: {
  handlers: ReturnType<typeof useExplorerWidthBlock>['edge']
  resizing: boolean
  /** With nothing open both panes are one grey, so the edge needs its grip to be seen. */
  gripAlwaysShown: boolean
}) {
  return (
    <div
      role="separator"
      aria-label="Resize explorer"
      aria-orientation="vertical"
      tabIndex={0}
      {...handlers}
      /* Takes no width: an 8px strip here left a dead gutter between the
         explorer's scrollbar and the panel edge. The grab area straddles
         the boundary instead, above both. */
      className="ltm-thinking-space-explorer-resizer group relative z-10 hidden w-0 shrink-0 items-stretch md:flex"
    >
      <span className="absolute inset-y-0 -left-1 w-2.5 cursor-col-resize" />
      {/* A short grip: says the edge can be dragged without ruling the two
          panes apart. With a document open the edge shows itself, so the grip
          waits for the pointer. It stands just past the boundary, clear of the
          list's scrollbar. */}
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute left-[3px] top-1/2 w-0.5 -translate-y-1/2 rounded-full transition-[height,background-color,opacity] duration-200 ease-out',
          gripAlwaysShown || resizing
            ? 'opacity-100'
            : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100',
          resizing
            ? 'h-16 bg-foreground/45'
            : 'h-10 bg-foreground/15 group-hover:h-16 group-hover:bg-foreground/35 group-focus-visible:h-16 group-focus-visible:bg-foreground/35',
        )}
      />
    </div>
  )
}
