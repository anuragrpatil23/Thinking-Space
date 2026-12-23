import { useEffect, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { HeadingBlock } from '@/components/lego_blocks/units/ui/HeadingBlock'
import WorkspacePaneFillBlock from '@/components/lego_blocks/units/ui/WorkspacePaneFillBlock'
import { ActionBarBlock, type TabActionBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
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
  /** Use the whole window however wide it is, for tables of many columns. Otherwise the page stops widening at a readable size. */
  wide?: boolean
  children: ReactNode
}) {
  const { isPhone } = useTabLayoutBlock()
  const header = (
    <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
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
    <div className={cn('mx-auto flex w-full flex-col gap-4 text-body text-foreground', !wide && 'max-w-[1480px]', isPhone && 'pb-[calc(var(--ltm-safe-bottom,0px)+5.5rem)]')}>
      {lead ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(290px,340px)]">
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
    </div>
  )
  return onSheet ? <WorkspacePaneFillBlock className="block overflow-y-auto px-8 py-5">{page}</WorkspacePaneFillBlock> : page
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

const NOTICE_TONE_CLASS: Record<TabNoticeBlock['tone'], string> = {
  plain: 'border-border/70 bg-card text-foreground',
  good: 'border-success-vivid/30 bg-card text-foreground',
  bad: 'border-destructive-vivid/40 bg-card text-foreground',
}

function TabNoticeItem({ notice }: { notice: TabNoticeBlock }) {
  useEffect(() => {
    const timer = window.setTimeout(() => dismissTabNoticeBlock(notice.id), notice.durationMs)
    return () => window.clearTimeout(timer)
  }, [notice.id, notice.durationMs])
  return (
    <div
      role={notice.tone === 'bad' ? 'alert' : 'status'}
      className={cn(
        'pointer-events-auto flex max-w-[min(92vw,520px)] items-center gap-3 rounded-panel border px-3.5 py-2.5 text-body shadow-float ltm-animate-fade-in',
        NOTICE_TONE_CLASS[notice.tone],
      )}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 shrink-0 rounded-full',
          notice.tone === 'good' ? 'bg-success-vivid' : notice.tone === 'bad' ? 'bg-destructive-vivid' : 'bg-muted-foreground/50',
        )}
      />
      <span className="line-clamp-4 min-w-0 flex-1 leading-snug [overflow-wrap:anywhere]">{notice.text}</span>
      {notice.action && (
        <button
          type="button"
          className="shrink-0 rounded-control px-2 py-1 text-body font-semibold text-foreground underline-offset-2 hover:underline"
          onClick={() => {
            void notice.action?.run()
            dismissTabNoticeBlock(notice.id)
          }}
        >
          {notice.action.label}
        </button>
      )}
      <button
        type="button"
        aria-label="Dismiss"
        className="shrink-0 rounded-control p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
        onClick={() => dismissTabNoticeBlock(notice.id)}
      >
        <APP_ICONS.close className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}

/** Draws the notices from `showTabNoticeBlock`. TabWorkspaceBlock includes it; a tab never adds one. */
export function TabNoticeHostBlock() {
  const notices = useSyncExternalStore(subscribeTabNoticesBlock, getTabNoticesBlock, getTabNoticesBlock)
  // Every mounted tab has a host, and tabs stay mounted behind the others: only the tab in front draws them.
  const shown = useRouteActivityBlock()
  if (!shown || notices.length === 0 || typeof document === 'undefined') return null
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--ltm-safe-bottom,0px)+1.25rem)] z-[140] flex flex-col items-center gap-2 px-4 max-sm:bottom-[calc(var(--ltm-safe-bottom,0px)+5.5rem)]">
      {notices.map(notice => <TabNoticeItem key={notice.id} notice={notice} />)}
    </div>,
    document.body,
  )
}
