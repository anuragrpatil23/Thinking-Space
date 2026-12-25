import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { NOTICE_PLACE_CLASS_BLOCK, NoticeLineBlock } from '@/components/lego_blocks/units/ui/NoticeLineBlock'
import { createPortal } from 'react-dom'
import { PageBarBlock } from '@/components/lego_blocks/units/ui/PageBarBlock'
import { HeadingBlock } from '@/components/lego_blocks/units/ui/HeadingBlock'
import WorkspacePaneFillBlock from '@/components/lego_blocks/units/ui/WorkspacePaneFillBlock'
import { ActionBarBlock, type TabActionBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { usePageOpensAtTopBlock } from '@/components/lego_blocks/hooks/units/usePlaceScrollBlock'
import { useTabLayoutBlock } from '@/components/lego_blocks/hooks/useTabLayoutBlock'
import {
  dismissTabNoticeBlock,
  getTabNoticesBlock,
  subscribeTabNoticesBlock,
  type TabNoticeBlock,
} from '@/services/lego_blocks/units/tabNoticeBlock'
import { cn } from '@/lib/utils'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'

// One page of a workspace tab, in the shape F9's pages have: a large title
// with one line under it, the page's actions on the right, then the content,
// with an optional column of summary panels beside it.
//
// It sits inside a TabWorkspaceBlock, which gives it the grey ground and the
// margins. It owns the title's size, where actions go and how the two columns
// behave, so a tab never sets those itself.

export function TabPageBlock({
  title,
  description,
  meta,
  actions = [],
  toolbar,
  lead,
  aside,
  onSheet = false,
  wide = false,
  children,
}: {
  title: string
  /** One line under the title: what this page is for ("Understand a business really well."), or a live summary. */
  description?: ReactNode
  /** On the right of the title: small quiet text (how fresh the data is, a count), or the switch that changes the whole page. */
  meta?: ReactNode
  /** Everything the page can do. The bar shows what fits and puts the rest in a menu. */
  actions?: TabActionBlock[]
  /** A row under the title for finding things: a SearchFieldBlock, a WorkspaceSegmentedBlock. */
  toolbar?: ReactNode
  /**
   * A narrow column on the right: the page's answer in a few numbers
   * (SummaryPanelBlocks). On a narrow window it moves above the content.
   */
  aside?: ReactNode
  /**
   * The one thing the page opens on (a chart, a timeline), when `aside` belongs beside it rather than
   * beside the whole page: the two start on the title's line and end together, and everything else
   * (`toolbar`, `children`) runs the full width under them. Let it stretch (`className="flex-1"`).
   */
  lead?: ReactNode
  /** The page is one white sheet, edge to edge, for content that brings no panels of its own (a board of tiles). */
  onSheet?: boolean
  /** Use the whole window however wide it is, for tables of many columns. Otherwise the page stands in the middle, at most 1080 wide, or 1480 with an `aside` or a `lead`. */
  wide?: boolean
  children: ReactNode
}) {
  const { isPhone } = useTabLayoutBlock()
  const top = usePageOpensAtTopBlock(title)
  const header = (
    <header ref={top} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
      <div className="min-w-0">
        <HeadingBlock level="page" className="mb-0">{title}</HeadingBlock>
        {description && <p className="mt-0.5 text-body text-muted-foreground">{description}</p>}
      </div>
      <div className="flex max-w-full flex-wrap items-center gap-x-3 gap-y-2 pt-1">
        {meta && <div className="text-label tabular-nums text-muted-foreground">{meta}</div>}
        <ActionBarBlock actions={actions} className="shrink flex-wrap" />
      </div>
    </header>
  )
  const page = (
    <PageBarBlock title={title} ground={onSheet ? 'bg-paper' : isPhone ? 'bg-background' : 'bg-ground'} className={cn('mx-auto flex w-full flex-col gap-4 text-body text-foreground', !wide && (lead || aside ? 'max-w-[1480px]' : 'max-w-[1080px]'), isPhone && 'pb-[calc(var(--ltm-safe-bottom,0px)+5.5rem)]')}>
      {lead ? (
        <div className={cn('grid grid-cols-1 gap-4', aside && 'lg:grid-cols-[minmax(0,1fr)_minmax(290px,340px)]')}>
          <div className="flex min-w-0 flex-col gap-4">{header}{lead}</div>
          {aside && <aside className="flex min-w-0 flex-col gap-4">{aside}</aside>}
        </div>
      ) : header}
      {toolbar && <div className="flex flex-wrap items-center gap-2">{toolbar}</div>}
      {aside && !lead ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="flex min-w-0 flex-col gap-4">{children}</div>
          <aside className="order-first flex min-w-0 flex-col gap-4 xl:order-none">{aside}</aside>
        </div>
      ) : (
        <div className="flex min-w-0 flex-col gap-4">{children}</div>
      )}
    </PageBarBlock>
  )
  return onSheet ? <WorkspacePaneFillBlock><div className="min-w-0 flex-1 overflow-y-auto px-8 py-5">{page}</div></WorkspacePaneFillBlock> : page
}

/** A titled part of a page: its title, then its content. Do not nest them. */
export function TabSectionBlock({
  title,
  trailing,
  children,
  className,
}: {
  title: string
  /** On the label's line, at its end: a WorkspaceSegmentedBlock, a count, a quiet link. */
  trailing?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    // With the page's own gap of 16px, 24 above a section and 8 under its heading.
    <section className={cn('mt-2 first:mt-0', className)}>
      <HeadingBlock level="section" trailing={trailing}>{title}</HeadingBlock>
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  )
}

/** How much longer a notice stays whose Undo is about to be pressed. */
const NOTICE_IN_HAND_MS = 2000

function TabNoticeItem({ notice }: { notice: TabNoticeBlock }) {
  const own = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // With the pointer on it, or the focus in it, it does not go away under the person's hand.
    const end = () => {
      if (own.current?.contains(document.activeElement) || own.current?.matches(':hover')) timer = window.setTimeout(end, NOTICE_IN_HAND_MS)
      else dismissTabNoticeBlock(notice.id)
    }
    let timer = window.setTimeout(end, notice.durationMs)
    return () => window.clearTimeout(timer)
  }, [notice.id, notice.durationMs])
  return <div ref={own} className="contents"><NoticeLineBlock text={notice.text} tone={notice.tone} action={notice.action} onDismiss={() => dismissTabNoticeBlock(notice.id)} /></div>
}

/** Draws the notices from `showTabNoticeBlock`. TabWorkspaceBlock includes it; a tab never adds one. */
export function TabNoticeHostBlock() {
  const notices = useSyncExternalStore(subscribeTabNoticesBlock, getTabNoticesBlock, getTabNoticesBlock)
  // Every mounted tab has a host, and tabs stay mounted behind the others: only the tab in front draws them.
  const shown = useRouteActivityBlock()
  if (!shown || typeof document === 'undefined') return null
  // The place stands there before a notice comes: a screen reader hears what is put into it, and not one that arrives with its words.
  return createPortal(
    <div aria-live="polite" className={NOTICE_PLACE_CLASS_BLOCK}>
      {notices.map(notice => <TabNoticeItem key={notice.id} notice={notice} />)}
    </div>,
    document.body,
  )
}
