import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Bookmark, Check, Circle, ListFilter, Star } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { PhoneLargeTitleBlock } from '@/components/lego_blocks/units/PhoneListBlock'
import { SwipeRowBlock } from '@/components/lego_blocks/units/ui/SwipeRowBlock'
import { PreviewMenuBlock } from '@/components/lego_blocks/units/ui/PreviewMenuBlock'
import OverflowMenuButtonBlock from '@/components/lego_blocks/units/ui/OverflowMenuButtonBlock'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import RssItemAnnotationMarksBlock from '@/components/lego_blocks/units/RssItemAnnotationMarksBlock'
import { usePullToRefreshBlock } from '@/components/lego_blocks/hooks/shared/usePullToRefreshBlock'
import { useConfirmDialogBlock } from '@/components/lego_blocks/hooks/useConfirmDialogBlock'
import { removeRssItemsBlock, setRssItemsReadBlock, toggleRssItemSavedBlock, toggleRssItemTagBlock } from '@/components/lego_blocks/hooks/shared/useRssFeedsBlock'
import type { RssThemeDigestEntryBlock } from '@/components/lego_blocks/integrations/RssDayListBlock'
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { rssRowIdBlock } from '@/services/lego_blocks/units/rssRowsBlock'
import type { RssDayInboxBlock, RssStoryBlock } from '@/services/lego_blocks/units/rssStoryBlock'
import { rssDayLabelBlock, rssStoryOthersLabelBlock } from '@/services/lego_blocks/units/rssStoryBlock'
import { hasTagBlock } from '@/services/lego_blocks/units/tagBlock'
import { useHeldDaysBlock, type DaysInViewBlock } from '@/components/lego_blocks/hooks/shared/useDaysInViewBlock'
import { NearEndBlock } from '@/components/lego_blocks/units/ui/NearEndBlock'
import { cn } from '@/lib/utils'
import { SpinnerBlock } from '@/components/lego_blocks/units/ui/SpinnerBlock'
import { LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'

// The Feed on the iPhone, as Mail and News lay out a list (approved mock,
// _briefs/feed-phone-mockup.html, 2026-12-22): one large title that folds into
// the bar, the day under it, one strip of sources that stays pinned, then the
// stories, dense. Read, save and the rest are swipes and a long press; the
// filters are one menu; Select is a word; pull down to refresh. The same day
// inbox the other lists read (buildRssDayInboxBlock), the same store actions.
// Pictures are drawn only for rows near the screen (IOS-MEMORY.md).

export interface RssPhoneSourceChipBlock { feedId: string; title: string; unread: number }

interface Props {
  days: RssDayInboxBlock[]
  /** The page's title says the day at the top. */
  inView?: DaysInViewBlock | null
  /** There are older days, drawn when the end is near. */
  onNearEnd?: () => void
  /** Grouped by the AI's themes: the themes stay as headings; otherwise a day's stories run newest first */
  byTheme: boolean
  /** The large title and what goes under it, from the page (F9's sections menu and day) */
  title: ReactNode
  compactTitle?: ReactNode
  below?: ReactNode
  chips: RssPhoneSourceChipBlock[]
  chosen: string[]
  onChoose: (feedIds: string[]) => void
  filterEntries: ContextMenuEntryBlock[]
  filterOn: boolean
  onOpen: (item: RssFeedItemBlock, rowId: string) => void
  presetTags: string[]
  onRefresh: () => void
  refreshing: boolean
  /** Stories are still being read, so an empty list does not say that there are none. */
  loading: boolean
  /** "Remove read articles" is running: the rows it would take, and its two answers */
  removal: { picks: Set<string>; onToggle: (item: RssFeedItemBlock) => void; onConfirm: () => void; onCancel: () => void } | null
  onOpenDigest?: (entry: RssThemeDigestEntryBlock) => void
}

const storyItems = (story: RssStoryBlock) => [story.lead.item, ...story.others.map(other => other.item)]
const timeOf = (item: RssFeedItemBlock) => (item.pubDate ? Date.parse(item.pubDate) || 0 : 0)
const clock = (item: RssFeedItemBlock) => (item.pubDate ? new Date(item.pubDate).toLocaleTimeString(appLocaleBlock(), { hour: 'numeric', minute: '2-digit' }) : '')

export default function RssPhoneListBlock(props: Props) {
  const { days, inView, onNearEnd, byTheme, chips, chosen, onChoose, filterEntries, filterOn, onOpen, presetTags, onRefresh, refreshing, loading, removal, onOpenDigest } = props
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  useHeldDaysBlock(inView, scrollerRef)
  const { pull } = usePullToRefreshBlock(scrollerRef, onRefresh, !refreshing)
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [menuFor, setMenuFor] = useState<RssStoryBlock | null>(null)
  const { confirm, confirmDialog } = useConfirmDialogBlock()
  const near = useNearRowsBlock(scrollerRef)

  // A day's stories, newest first across sources; by theme the themes stay as headings
  const sections = useMemo(() => days.map(day => ({
    day: day.day,
    unread: day.unreadCount,
    groups: byTheme
      ? day.sources.map(source => ({ key: `${day.day}|${source.feedId}`, heading: source.feedTitle, stories: source.stories, digest: source.digest }))
      : [{ key: day.day, heading: null as string | null, stories: day.sources.flatMap(source => source.stories).sort((a, b) => timeOf(b.lead.item) - timeOf(a.lead.item)), digest: undefined }],
  })), [days, byTheme])
  const allStories = useMemo(() => sections.flatMap(s => s.groups.flatMap(g => g.stories)), [sections])

  const endSelecting = () => { setSelecting(false); setSelected(new Set()) }
  const picked = allStories.filter(story => selected.has(story.lead.item.id))
  const tap = useCallback((story: RssStoryBlock, rowId: string) => {
    if (removal) { removal.onToggle(story.lead.item); return }
    if (selecting) {
      setSelected(prev => {
        const next = new Set(prev)
        if (next.has(story.lead.item.id)) next.delete(story.lead.item.id)
        else next.add(story.lead.item.id)
        return next
      })
      return
    }
    onOpen(story.lead.item, rowId)
  }, [removal, selecting, onOpen])

  const removePicked = async () => {
    const ids = picked.flatMap(story => storyItems(story).map(item => item.id))
    if (ids.length === 0) return
    const ok = await confirm({
      title: `Remove ${picked.length} ${picked.length === 1 ? 'story' : 'stories'}?`,
      description: 'Their saved copies leave this device and your folder. Kept stories, tags and notes on them go too.',
      confirmLabel: 'Remove',
      destructive: true,
    })
    if (!ok) return
    removeRssItemsBlock(ids)
    endSelecting()
  }

  const storyMenu = (story: RssStoryBlock): ContextMenuEntryBlock[] => {
    const item = story.lead.item
    return [
      { key: 'open', label: 'Open', onClick: () => onOpen(item, rssRowIdBlock('phone', item.id)) },
      { key: 'read', label: story.read ? 'Mark as unread' : 'Mark as read', onClick: () => setRssItemsReadBlock(storyItems(story), !story.read) },
      { key: 'save', label: item.keep ? 'Do not keep' : 'Keep', onClick: () => toggleRssItemSavedBlock(item) },
      ...(presetTags.length > 0 ? [{ key: 'sep-tags', kind: 'separator' as const }] : []),
      ...presetTags.map(tag => ({ key: `tag:${tag}`, label: tag, checked: hasTagBlock(item.tags ?? [], tag), onClick: () => toggleRssItemTagBlock(item, tag) })),
      { key: 'sep-source', kind: 'separator' as const },
      { key: 'only', label: `Only ${story.lead.feedTitle}`, onClick: () => onChoose([story.lead.feedId]) },
    ]
  }

  const now = new Date()
  const selectWord = (
    <button
      type="button"
      onClick={() => (selecting ? endSelecting() : setSelecting(true))}
      disabled={removal !== null}
      className="ltm-touch-target px-2 text-section text-link disabled:opacity-40"
    >
      {selecting ? 'Done' : 'Select'}
    </button>
  )
  const filterButton = (
    <OverflowMenuButtonBlock
      entries={filterEntries}
      title="Filter and view"
      icon={ListFilter}
      on={filterOn}
      className="ltm-touch-target rounded-full !p-1.5 !text-link [&_svg]:h-5 [&_svg]:w-5"
    />
  )

  return (
    <div className="relative h-full min-h-0">
      {(pull > 0 || refreshing) && (
        <div className="pointer-events-none absolute inset-x-0 top-[calc(var(--ltm-safe-top,0px)+0.25rem)] z-30 flex justify-center" aria-hidden>
          {refreshing
            ? <SpinnerBlock className="h-5 w-5 text-muted-foreground" />
            : <APP_ICONS.refresh className="h-5 w-5 text-muted-foreground" style={{ opacity: pull, transform: `rotate(${pull * 270}deg)` }} />}
        </div>
      )}
      <div ref={scrollerRef} className="h-full scroll-pt-28 overflow-y-auto overscroll-contain bg-background pb-[calc(var(--ltm-safe-bottom,0px)+7rem)]">
        <PhoneLargeTitleBlock
          title={props.title}
          compactTitle={props.compactTitle}
          below={props.below}
          trailing={<div className="flex items-center gap-1">{filterButton}{selectWord}</div>}
        />
        {/* Sources: pinned under the bar. A tap shows only that one; a long press adds or takes it from several. */}
        <div className="sticky top-11 z-[15] flex gap-2 overflow-x-auto bg-background px-4 pb-2.5 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <SourceChipBlock label="All" count={chips.reduce((n, chip) => n + chip.unread, 0)} on={chosen.length === 0} onTap={() => onChoose([])} />
          {chips.map(chip => (
            <SourceChipBlock
              key={chip.feedId}
              label={chip.title}
              count={chip.unread}
              on={chosen.includes(chip.feedId)}
              onTap={() => onChoose(chosen.length === 1 && chosen[0] === chip.feedId ? [] : [chip.feedId])}
              onHold={() => onChoose(chosen.includes(chip.feedId) ? chosen.filter(id => id !== chip.feedId) : [...chosen, chip.feedId])}
            />
          ))}
        </div>
        {sections.length === 0 && (loading
          ? <LoadingStateBlock bare rows={8} label="Fetching the stories" />
          : <p role="status" className="px-4 py-10 text-center text-section text-muted-foreground">No stories here.</p>)}
        {sections.map(section => (
          <section key={section.day} data-day-part={section.day === 'undated' ? undefined : section.day}>
            <DayHeadBlock day={section.day} unread={section.unread} now={now} />
            {section.groups.map(group => (
              <div key={group.key}>
                {group.heading && <div className="px-4 pb-1 pt-3 text-body font-semibold text-foreground">{group.heading}</div>}
                <div className="bg-paper">
                  {group.stories.map(story => {
                    const item = story.lead.item
                    const rowId = rssRowIdBlock(`phone:${section.day}`, item.id)
                    return (
                      <SwipeRowBlock
                        key={rowId}
                        className="[&+&]:before:absolute [&+&]:before:left-7 [&+&]:before:right-0 [&+&]:before:top-0 [&+&]:before:z-10 [&+&]:before:h-[0.5px] [&+&]:before:bg-border"
                        leading={selecting || removal ? undefined : { key: 'read', label: story.read ? 'Unread' : 'Read', tone: 'accent', icon: story.read ? <Circle className="h-5 w-5" /> : <Check className="h-5 w-5" />, onAction: () => setRssItemsReadBlock(storyItems(story), !story.read) }}
                        trailing={selecting || removal ? [] : [
                          { key: 'save', label: item.keep ? 'Kept' : 'Keep', tone: 'warning', icon: <Bookmark className={cn('h-5 w-5', item.keep && 'fill-current')} />, onAction: () => toggleRssItemSavedBlock(item) },
                          { key: 'more', label: 'More', tone: 'muted', icon: <APP_ICONS.more className="h-5 w-5" />, onAction: () => setMenuFor(story) },
                        ]}
                        onLongPress={selecting || removal ? undefined : () => setMenuFor(story)}
                      >
                        <PhoneStoryRowBlock
                          story={story}
                          rowId={rowId}
                          onTap={tap}
                          showPicture={near.has(rowId)}
                          watch={near.watch}
                          mark={removal ? (removal.picks.has(item.id) ? 'going' : 'staying') : selecting ? (selected.has(item.id) ? 'picked' : 'unpicked') : null}
                        />
                      </SwipeRowBlock>
                    )
                  })}
                  {group.digest && onOpenDigest && (group.digest.note || group.digest.cited.length > 0) && (
                    <button type="button" onClick={() => onOpenDigest({ key: group.key, theme: group.heading ?? '', digest: group.digest! })} className="ltm-touch-row flex w-full flex-col gap-0.5 border-t-[0.5px] border-border px-4 py-2.5 pl-7 text-left">
                      <span className="text-body font-semibold">From other sources</span>
                      <span className="line-clamp-2 text-body text-muted-foreground">{group.digest.note ?? group.digest.cited.map(c => c.topic).join('; ')}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </section>
        ))}
        {onNearEnd && <NearEndBlock onNear={onNearEnd} />}
      </div>

      {/* Select, and "Remove read articles": their answers at the bottom, over the list and clear of the tab bar */}
      {(selecting || removal) && (
        <div data-on-control="" className="absolute inset-x-3 bottom-[calc(var(--ltm-safe-bottom,0px)+5.25rem)] z-30 flex items-center gap-1 large-text:flex-wrap large-text:justify-between rounded-panel bg-card px-3 py-1.5 shadow-float ltm-opens">
          {removal ? (
            <>
              <span className="min-w-0 flex-1 truncate text-body text-muted-foreground large-text:basis-full large-text:px-2.5 large-text:pt-1">{removal.picks.size === 0 ? 'Nothing to remove' : `${removal.picks.size} will go`}</span>
              <button type="button" onClick={removal.onCancel} className="ltm-touch-target inline-flex items-center px-3 text-section text-link">Cancel</button>
              <button type="button" onClick={removal.onConfirm} disabled={removal.picks.size === 0} className="ltm-touch-target inline-flex items-center px-3 text-section font-semibold text-destructive disabled:opacity-40">Remove</button>
            </>
          ) : (
            <>
              <span className="min-w-0 flex-1 truncate text-body text-muted-foreground large-text:basis-full large-text:px-2.5 large-text:pt-1">{picked.length === 0 ? 'Tap stories' : `${picked.length} selected`}</span>
              <button type="button" disabled={picked.length === 0} onClick={() => { setRssItemsReadBlock(picked.flatMap(storyItems), true); endSelecting() }} className="ltm-touch-target inline-flex items-center px-2.5 text-section text-link disabled:opacity-40">Mark read</button>
              <button type="button" disabled={picked.length === 0} onClick={() => { for (const story of picked) if (!story.lead.item.keep) toggleRssItemSavedBlock(story.lead.item); endSelecting() }} className="ltm-touch-target inline-flex items-center px-2.5 text-section text-link disabled:opacity-40">Keep</button>
              <button type="button" disabled={picked.length === 0} onClick={() => { void removePicked() }} className="ltm-touch-target inline-flex items-center px-2.5 text-section text-destructive disabled:opacity-40">Remove</button>
            </>
          )}
        </div>
      )}

      {menuFor && (
        <PreviewMenuBlock
          label={menuFor.lead.item.title}
          onClose={() => setMenuFor(null)}
          entries={storyMenu(menuFor)}
          preview={<StoryPreviewBlock story={menuFor} />}
        />
      )}
      {confirmDialog}
    </div>
  )
}

const DayHeadBlock = ({ day, unread, now }: { day: string; unread: number; now: Date }) => (
  <div className="flex items-baseline justify-between px-4 pb-1.5 pt-3.5 text-body font-semibold text-muted-foreground">
    <span>{rssDayLabelBlock(day, now)}</span>
    {unread > 0 && <span className="font-normal tabular-nums">{unread} unread</span>}
  </div>
)

function SourceChipBlock({ label, count, on, onTap, onHold }: { label: string; count: number; on: boolean; onTap: () => void; onHold?: () => void }) {
  const timer = useRef<number | null>(null)
  const held = useRef(false)
  const clear = () => { if (timer.current !== null) window.clearTimeout(timer.current); timer.current = null }
  useEffect(() => clear, [])
  return (
    <button
      type="button"
      aria-pressed={on}
      onPointerDown={onHold ? (event) => {
        if (event.pointerType !== 'touch') return
        held.current = false
        timer.current = window.setTimeout(() => { held.current = true; onHold() }, 480)
      } : undefined}
      onPointerUp={clear}
      onPointerCancel={clear}
      onPointerLeave={clear}
      onContextMenu={(event) => event.preventDefault()}
      onClick={() => { if (held.current) { held.current = false; return } onTap() }}
      className={cn(
        'ltm-touch-target shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-body font-medium transition-[transform,background-color] duration-150 active:scale-95 motion-reduce:transition-none [-webkit-touch-callout:none]',
        on ? 'bg-control-on text-white' : 'bg-muted text-foreground',
      )}
    >
      {label}
      {count > 0 && <span className={cn('ml-1.5 font-normal tabular-nums', on ? 'text-white/80' : 'text-muted-foreground')}>{count}</span>}
    </button>
  )
}

const PhoneStoryRowBlock = memo(function PhoneStoryRowBlock({ story, rowId, onTap, showPicture, watch, mark }: {
  story: RssStoryBlock
  rowId: string
  onTap: (story: RssStoryBlock, rowId: string) => void
  showPicture: boolean
  /** Tells the list when this row is near the screen; returns the undo */
  watch: (node: HTMLElement) => () => void
  /** Select or removal: whether this row is in */
  mark: 'picked' | 'unpicked' | 'going' | 'staying' | null
}) {
  const item = story.lead.item
  const others = rssStoryOthersLabelBlock(story)
  const [pictureFailed, setPictureFailed] = useState(false)
  const rowRef = useRef<HTMLButtonElement | null>(null)
  useEffect(() => (rowRef.current ? watch(rowRef.current) : undefined), [watch])
  const summary = item.aiSummary ? item.aiSummary.text.replace(/\n/g, ' ') : item.description
  return (
    <button
      ref={rowRef}
      data-row={rowId}
      type="button"
      onClick={() => onTap(story, rowId)}
      className={cn('flex w-full gap-3 py-2.5 pr-4 text-left active:bg-muted', mark === 'picked' || mark === 'unpicked' ? 'pl-12' : 'pl-7', mark === 'going' && 'bg-destructive-vivid/10')}
    >
      {mark === 'picked' || mark === 'unpicked'
        ? <span className={cn('absolute left-3.5 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full border', mark === 'picked' ? 'border-control-on bg-control-on text-white' : 'border-border')}>{mark === 'picked' && <Check className="h-3.5 w-3.5" />}</span>
        : !story.read && <span className="absolute left-[11px] top-[15px] h-2.5 w-2.5 rounded-full bg-control-on" aria-label="Unread" />}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-body text-muted-foreground">
          <span className="min-w-0 truncate font-semibold text-foreground">{story.lead.feedTitle}</span>
          {item.keep && <Bookmark className="h-3 w-3 shrink-0 fill-current text-warning-vivid" aria-label="Kept" />}
          {item.important && <Star className="h-3 w-3 shrink-0 fill-current text-warning-vivid" aria-label="Important" />}
          {(item.tags ?? []).length > 0 && <span className="truncate text-caption text-warning-strong">{(item.tags ?? []).join(', ')}</span>}
          <RssItemAnnotationMarksBlock itemId={item.id} className="shrink-0" />
          <span className="ml-auto shrink-0 tabular-nums">{clock(item)}</span>
        </span>
        <span className={cn('mt-0.5 block text-section leading-snug', story.read ? 'text-muted-foreground' : 'font-semibold text-foreground', mark === 'going' && 'line-through')}>{item.title}</span>
        {summary && (
          <span className="mt-0.5 line-clamp-2 text-body leading-snug text-muted-foreground">
            {item.aiSummary && <span className="rounded bg-tone-violet-vivid/15 px-1 text-micro font-semibold text-tone-violet">AI</span>}{item.aiSummary && ' '}
            {summary}
          </span>
        )}
        {others && <span className="mt-0.5 block truncate text-caption text-muted-foreground" title={others.title}>{others.label}</span>}
      </span>
      {item.imageUrl && !pictureFailed && (
        <span className="mt-5 h-16 w-16 shrink-0 overflow-hidden rounded-[10px] bg-muted">
          {showPicture && <img src={item.imageUrl} alt="" loading="lazy" decoding="async" onError={() => setPictureFailed(true)} className="h-full w-full object-cover" />}
        </span>
      )}
    </button>
  )
})

function StoryPreviewBlock({ story }: { story: RssStoryBlock }) {
  const item = story.lead.item
  const points = item.aiSummary ? item.aiSummary.text.split('\n').filter(Boolean) : []
  return (
    <div className="flex flex-col gap-1.5 p-4">
      <div className="flex justify-between text-body text-muted-foreground"><span className="font-semibold text-foreground">{story.lead.feedTitle}</span><span>{clock(item)}</span></div>
      <div className="text-heading font-semibold leading-snug">{item.title}</div>
      {points.length > 0
        ? <ul className="mt-1 space-y-1 text-section leading-snug text-foreground/85">{points.slice(0, 5).map(point => <li key={point} className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-muted-foreground/60" />{point}</li>)}</ul>
        : item.description && <p className="line-clamp-6 text-section leading-snug text-muted-foreground">{item.description}</p>}
    </div>
  )
}

/** Which rows are near the screen, so only their pictures are decoded. One observer for the list. */
function useNearRowsBlock(scrollerRef: React.RefObject<HTMLDivElement | null>): { has: (rowId: string) => boolean; watch: (node: HTMLElement) => () => void } {
  const [nearIds, setNearIds] = useState<Set<string>>(() => new Set())
  const observerRef = useRef<IntersectionObserver | null>(null)
  const watched = useRef(new Set<HTMLElement>())
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      setNearIds(prev => {
        let next: Set<string> | null = null
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.row
          if (!id || entry.isIntersecting === prev.has(id)) continue
          next ??= new Set(prev)
          if (entry.isIntersecting) next.add(id)
          else next.delete(id)
        }
        return next ?? prev
      })
    }, { root: scrollerRef.current, rootMargin: '600px 0px' })
    observerRef.current = observer
    for (const node of watched.current) observer.observe(node)
    return () => { observer.disconnect(); observerRef.current = null }
  }, [scrollerRef])
  const watch = useCallback((node: HTMLElement) => {
    watched.current.add(node)
    observerRef.current?.observe(node)
    return () => {
      watched.current.delete(node)
      observerRef.current?.unobserve(node)
    }
  }, [])
  return useMemo(() => ({ has: (rowId: string) => nearIds.has(rowId), watch }), [nearIds, watch])
}
