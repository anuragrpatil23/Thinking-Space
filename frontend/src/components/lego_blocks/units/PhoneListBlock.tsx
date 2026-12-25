import { isShortValueBlock } from '@/services/lego_blocks/units/systemTextSizeBlock'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { scrollerOfBlock, watchPassedBlock } from '@/components/lego_blocks/hooks/units/usePageBarHeadingBlock'
import { EDGE_ROW_CLASS_BLOCK, SELECTED_ITEM_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'

/**
 * iOS inset-grouped list primitives, for the phone pages whose "list" is a
 * reused desktop sidebar (a personal tab, Settings).
 *
 * The thing that makes those pages read as a web nav rather than an iOS list
 * is not the row height — it is that the rows float on the page background
 * with gaps between them. A real grouped list is one filled card with
 * text-inset hairlines, full-contrast labels, and a chevron on anything that
 * pushes. That is what these render.
 *
 * Desktop keeps its own markup: this is a phone-only shape, and callers gate
 * on their existing `phoneListMode` flag rather than passing a surface prop.
 */

export function PhoneListSectionHeaderBlock({ children, className, onOpen }: {
  children: ReactNode
  className?: string
  /** The heading opens a page of its own (a project's). */
  onOpen?: () => void
}) {
  return (
    <h2 className={cn(
      'px-4 pb-2 pt-6 text-body font-medium text-muted-foreground',
      className,
    )}>
      {onOpen
        ? <button type="button" onClick={onOpen} className="-my-3.5 flex w-full items-center gap-1 py-3.5 text-left text-foreground">{children}<ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" /></button>
        : children}
    </h2>
  )
}

/**
 * `enabled={false}` drops the card styling but keeps the wrapper element, so a
 * call site can share one container between its phone list and its desktop
 * nav (whose spacing utilities live in `className`) without branching twice.
 */
export function PhoneListGroupBlock({ enabled = true, children, className }: {
  enabled?: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn(enabled && 'mx-4 overflow-hidden rounded-[10px] bg-card', className)}>
      {children}
    </div>
  )
}

export function PhoneListRowBlock({
  icon,
  label,
  trailing,
  showChevron = true,
  selected = false,
  onClick,
  className,
}: {
  icon?: ReactNode
  label: ReactNode
  /** Secondary value shown before the chevron (a count, a current setting). */
  trailing?: ReactNode
  showChevron?: boolean
  /** Only meaningful where a detail pane is visible at the same time. */
  selected?: boolean
  onClick?: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      aria-current={selected || undefined}
      onClick={onClick}
      className={cn(
        // `active:` is the touch equivalent of the desktop `hover:` these rows
        // used to carry — on a touch screen hover never fires, so a tap had no
        // feedback at all until the next screen appeared.
        'relative flex min-h-[44px] w-full items-center gap-3 px-4 py-2.5 text-left',
        'text-section text-foreground transition-colors active:bg-foreground/[0.06]',
        // Hairline inset to the label, not the card edge — the iOS separator
        // rule. `last:` drops it so the card bottom is one clean edge.
        'after:pointer-events-none after:absolute after:bottom-0 after:right-0 after:h-px after:bg-border/60',
        icon ? 'after:left-[3.25rem]' : 'after:left-4',
        'last:after:hidden',
        EDGE_ROW_CLASS_BLOCK,
        selected && [SELECTED_ITEM_CLASS_BLOCK, 'after:hidden'],
        className,
      )}
    >
      {icon}
      {/* A name goes on over a second line: a phone has no hover to show the rest of it. */}
      {/* With the system's larger text a value that does not fit beside its name goes under it. */}
      <span className={cn('contents', !isShortValueBlock(trailing) && 'large-text:flex large-text:min-w-0 large-text:flex-1 large-text:flex-wrap large-text:gap-x-3')}>
        <span className={cn('min-w-0 flex-1 large-text:flex-auto', typeof label === 'string' ? 'line-clamp-2 leading-snug' : 'truncate')}>{label}</span>
        {trailing !== undefined && trailing !== null && (
          <span className="shrink-0 text-title tabular-nums text-muted-foreground">{trailing}</span>
        )}
      </span>
      {showChevron && (
        <ChevronRight className="-mr-1 h-4 w-4 shrink-0 text-muted-foreground/45" />
      )}
    </button>
  )
}

/**
 * iOS large-title nav bar: a big title that scrolls away, and a compact blurred
 * bar that materializes underneath the status bar as it goes.
 *
 * Deliberately not Swift. The scroller is the web view, so a UIKit nav bar would
 * need the web scroll offset bridged to native on every frame — a JS->native hop
 * in a 60fps path, for a bar that here is pure presentation. Sticky positioning
 * collapses in the same layout pass as the scroll that caused it.
 *
 * It also fixes a plain bug: these phone pages reserved nothing at the top, so
 * rows scrolled under the status bar with no backdrop and smeared into the clock.
 *
 * Render it as the FIRST child of the scrolling element. It returns a fragment,
 * not a wrapper: `position: sticky` is confined to its parent's box, so a
 * wrapper around the bar and the title made the bar scroll away the moment the
 * title did. Its parent has to BE the scroller. That is also why these pages
 * carry no top/side padding on their scroller — the bar spans edge to edge and
 * the rows inset themselves (`PhoneListGroupBlock`).
 *
 * The bar reserves no safe-area inset of its own: the shell already pads
 * `.ltm-app-main` by `--ltm-safe-top`, and padding here too stacked two status
 * bars' worth of dead space above the title.
 */
export function PhoneLargeTitleBlock({ title, leading, trailing, compactTitle, below }: {
  title: ReactNode
  /** The way back, at the bar's leading edge, always visible. */
  leading?: ReactNode
  /** Optional action rendered at the bar's trailing edge, always visible. */
  trailing?: ReactNode
  /** What the bar shows once the large title has gone under it, when that is
   *  not the title itself (the title is a menu; the bar adds the day). */
  compactTitle?: ReactNode
  /** A line under the large title (the day, a count), scrolling with it. */
  below?: ReactNode
}) {
  const barRef = useRef<HTMLDivElement | null>(null)
  const titleRef = useRef<HTMLHeadingElement | null>(null)
  const [collapsed, setCollapsed] = useState(false)

  useEffect(() => {
    const bar = barRef.current
    const bigTitle = titleRef.current
    if (!bar || !bigTitle) return

    // When the large title has slid under the bar, not at a fixed scroll place: that is what makes the handoff
    // read as one motion.
    const scroller = scrollerOfBlock(bar)
    const watcher = scroller && watchPassedBlock(scroller, (_title, passed) => setCollapsed(passed))
    watcher?.observe(bigTitle)
    return () => watcher?.disconnect()
  }, [])

  return (
    <>
      {/* `isolate` + explicit z-order, not DOM order: the frosted variant of
          this bar used `backdrop-filter`, which promotes the layer to its own
          compositing context, and WebKit then painted it OVER later siblings
          that only had `z-index: auto` — the compact title appeared for a frame
          or two and was then covered by its own backdrop (2026-08-02). The blur
          is gone now (see below) but the explicit order stays: it is what the
          layout was debugged against. */}
      <div ref={barRef} className="sticky top-0 z-20 isolate">
        {/* Opaque, not frosted (2026-08-02). Translucent + blurred read as
            muddy against the list scrolling under it; a flat bar is cleaner and
            matches the rest of the phone chrome. */}
        <div
          aria-hidden
          className={cn(
            'absolute inset-0 z-0 border-b border-border/60 bg-background',
            'transition-opacity duration-150 ease-out',
            collapsed ? 'opacity-100' : 'opacity-0',
          )}
        />
        <div className="relative z-10 flex h-11 items-center justify-center px-4">
          {leading && <div className="absolute left-1 flex max-w-[45%] items-center">{leading}</div>}
          <span className={cn(
            'truncate text-section font-semibold text-foreground',
            leading && 'max-w-[45%]',
            'transition-[opacity,visibility] duration-150 ease-out',
            // Not only unseen: VoiceOver would read the title twice, and a menu in it could be pressed.
            collapsed ? 'opacity-100' : 'invisible opacity-0',
          )}>
            {compactTitle ?? title}
          </span>
          {trailing && <div className="absolute right-2 flex items-center">{trailing}</div>}
        </div>
      </div>
      <h1
        ref={titleRef}
        className="px-4 pb-2 text-4xl font-bold leading-[1.15] tracking-[-0.02em] text-foreground"
      >
        {title}
      </h1>
      {below && <div className="px-4 pb-2">{below}</div>}
    </>
  )
}

/** Icon sizing shared by every row in these lists. */
export const PHONE_LIST_ICON_CLASS_BLOCK = 'h-[20px] w-[20px] shrink-0 text-muted-foreground'
