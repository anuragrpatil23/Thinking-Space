import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { CalendarDays, Rss } from 'lucide-react'
import { useFocusHandedOverBlock } from '@/components/lego_blocks/hooks/shared/useFocusHandedOverBlock'
import { useRssTimelineMarksBlock, useRssTimelineSelectionBlock } from '@/components/lego_blocks/hooks/shared/useRssTimelineMarksBlock'
import { readRssTimelinePlaceBlock, useRssTimelinePlaceBlock } from '@/components/lego_blocks/hooks/shared/useRssTimelinePlaceBlock'
import { useRssTimelinePullBlock } from '@/components/lego_blocks/hooks/shared/useRssTimelinePullBlock'
import RssTimelineCardBlock from '@/components/lego_blocks/units/RssTimelineCardBlock'
import { RssTimelineFailedFeedsBlock, RssTimelinePullBlock, RssTimelineSelectionBarBlock, RssTimelineSourceTabsBlock } from '@/components/lego_blocks/units/RssTimelinePartsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'
import { EmptyStateBlock, StateLineBlock, LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { cn } from '@/lib/utils'
import { buildRssTimelineDayGroupsBlock, rssItemDayKeyBlock, type RssTimelineDayGroupBlock } from '@/services/lego_blocks/units/rssDayBlock'
import { collapseDuplicateRssEntriesBlock, rssAlsoInLabelBlock } from '@/services/lego_blocks/units/rssDuplicateBlock'
import type { RssFeedItemBlock, RssFeedResultBlock } from '@/services/lego_blocks/units/rssFeedBlock'

interface RssTimelineBlockProps {
  /** The sources stand in a list beside the timeline. */
  sourcesListed?: boolean
  feeds: RssFeedResultBlock[]
  /** Feeds whose fetch is still outstanding — drives the skeleton and the
   *  "loading more sources" footer instead of a blank list. */
  loadingFeedIds: Set<string>
  /** True while an explicit refresh is in flight — keeps the spinner up after
   *  the finger lifts. */
  refreshing: boolean
  onRefresh: () => void
  onOpen: (item: RssFeedItemBlock) => void
  onViewed: (item: RssFeedItemBlock) => void
  onMarkRead: (items: RssFeedItemBlock[]) => void
  onUnmarkRead: (item: RssFeedItemBlock) => void
  onToggleSaved: (item: RssFeedItemBlock) => void
}

/** The articles of the chosen source, and of them those listed: with every source, only what is unread or was read in this visit. */
function useTimelineArticles(feeds: RssFeedResultBlock[], selectedSourceId: string, sessionHandledIds: Set<string>) {
  // One card per article. The source is chosen first, so browsing one source
  // still shows every article it carries.
  const entries = useMemo(() => collapseDuplicateRssEntriesBlock(
    feeds
      .filter(feed => selectedSourceId === '__all__' || feed.feedId === selectedSourceId)
      .flatMap(feed => feed.items.map(item => ({ item, feedTitle: feed.feedTitle }))),
  ).sort((a, b) => new Date(b.item.pubDate ?? 0).getTime() - new Date(a.item.pubDate ?? 0).getTime()), [feeds, selectedSourceId])
  const filteredEntries = selectedSourceId === '__all__'
    ? entries.filter(({ item }) => !item.read || sessionHandledIds.has(item.id))
    : entries
  // Day groups over the WHOLE filtered list, not just the rendered window —
  // the jump has to be able to reach a day that isn't rendered yet.
  const dayGroups = useMemo(
    () => buildRssTimelineDayGroupsBlock(filteredEntries.map(entry => entry.item.pubDate)),
    [filteredEntries],
  )
  return { entries, filteredEntries, dayGroups }
}

/** The date and Select, level with each other whatever the tabs next to them measure. */
function BarButtons({ daysButton, daysOpen, onDays, onSelect }: {
  daysButton: RefObject<HTMLButtonElement>
  daysOpen: boolean
  onDays: () => void
  onSelect: () => void
}) {
  return (
    <div className="flex items-center gap-2 self-start">
      <Button
        type="button"
        ref={daysButton}
        onClick={onDays}
        aria-label="Jump to a date"
        aria-expanded={daysOpen}
        title="Jump to a date"
        square
        className={cn(daysOpen && 'bg-muted text-foreground')}
      >
        <CalendarDays />
      </Button>
      {/* The word, as in iOS Mail: a list-and-ticks icon means a task elsewhere in the app */}
      <Button type="button" onClick={onSelect} aria-label="Select articles" title="Select articles" variant="outline" size="sm">
        Select
      </Button>
    </div>
  )
}

/** A deliberately spacious, low-input RSS surface. It is a view over the same
 * feed model as the compact explorer—not a second reader implementation. */
export default function RssTimelineBlock({
  feeds,
  loadingFeedIds,
  refreshing,
  onRefresh,
  onOpen,
  onViewed,
  onMarkRead,
  onUnmarkRead,
  onToggleSaved,
  sourcesListed,
}: RssTimelineBlockProps) {
  // Read once, at mount: this is where the reader was before it navigated away.
  const [initialPlace] = useState(readRssTimelinePlaceBlock)
  const [selectedSourceId, setSelectedSourceId] = useState<string>(() => initialPlace?.sourceId ?? '__all__')
  const [datePickerOpen, setDatePickerOpen] = useState(false)
  const daysButton = useRef<HTMLButtonElement>(null)
  const closeDays = () => { setDatePickerOpen(false); daysButton.current?.focus({ preventScroll: true }) }
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const { pullDistance, pullHandlers } = useRssTimelinePullBlock(scrollerRef, onRefresh)
  const { sessionHandledIds, unmarkedIds, handleViewed, handleMarkRead, handleUnmarkRead } = useRssTimelineMarksBlock({ onViewed, onMarkRead, onUnmarkRead })
  const sources = useMemo(() => feeds.map(feed => ({ id: feed.feedId, title: feed.feedTitle })), [feeds])
  const { entries, filteredEntries, dayGroups } = useTimelineArticles(feeds, selectedSourceId, sessionHandledIds)
  const { selectionMode, startSelection, selectedIds, toggleSelection, selectedItems, leaveSelection } = useRssTimelineSelectionBlock(entries)
  const bar = useSelectingFocusBlock(selectionMode)
  const { renderedCount, loadMoreRef, registerCardNode, registerDayHeader, handleScroll, startOver, jumpToDay } = useRssTimelinePlaceBlock({ scrollerRef, entries: filteredEntries, sourceId: selectedSourceId, initialPlace })
  const visibleEntries = filteredEntries.slice(0, renderedCount)

  // The restored source tab can point at a feed that has since been removed.
  // Fall back rather than showing an permanently empty timeline.
  useEffect(() => {
    if (selectedSourceId === '__all__' || feeds.length === 0) return
    if (!feeds.some(feed => feed.feedId === selectedSourceId)) setSelectedSourceId('__all__')
  }, [feeds, selectedSourceId])

  const changeSource = (sourceId: string) => {
    startOver()
    setSelectedSourceId(sourceId)
  }

  const markSelectedRead = () => {
    if (selectedItems.length === 0) return
    handleMarkRead(selectedItems)
    leaveSelection()
  }

  const failedFeeds = useMemo(() => feeds.filter(feed => feed.error), [feeds])
  const stillLoading = loadingFeedIds.size > 0
  const showSkeleton = stillLoading && filteredEntries.length === 0

  return (
    <div
      ref={scrollerRef}
      onScroll={handleScroll}
      {...pullHandlers}
      className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain bg-background pb-20 text-foreground"
    >
      <RssTimelinePullBlock distance={pullDistance} refreshing={refreshing} />
      <div ref={bar} className="sticky top-0 z-10 border-b border-border/60 bg-background/85 backdrop-blur-xl">
        {selectionMode ? (
          <RssTimelineSelectionBarBlock count={selectedItems.length} onMarkRead={markSelectedRead} onLeave={leaveSelection} />
        ) : (
          // Tabs and the select action share one row — the article count lived
          // here and cost a whole row for a number the panel header already shows.
          <div className="flex items-stretch gap-2 px-4 pt-2">
            <RssTimelineSourceTabsBlock sources={sources} chosen={selectedSourceId} onChoose={changeSource} listed={sourcesListed} />
            <BarButtons
              daysButton={daysButton}
              daysOpen={datePickerOpen}
              onDays={() => setDatePickerOpen(open => !open)}
              onSelect={startSelection}
            />
          </div>
        )}
        {/* In the bar and not under it: both stick to the top, and the days lay over the button that puts them away. */}
        {!selectionMode && datePickerOpen && dayGroups.length > 0 && <DayStripBlock groups={dayGroups} onPick={jumpToDay} onClose={closeDays} />}
      </div>

      <div className="mx-auto max-w-2xl">
        <RssTimelineFailedFeedsBlock failedFeeds={failedFeeds} />

        {showSkeleton && <LoadingStateBlock bare rows={8} label="Fetching the stories" />}

        {!showSkeleton && filteredEntries.length === 0 && (
          <div className="py-20">
            <EmptyStateBlock
              fill done={selectedSourceId === '__all__'}
              icon={Rss}
              title={selectedSourceId === '__all__' ? "You're all caught up" : 'Nothing here yet'}
              description={selectedSourceId === '__all__'
                ? 'Read articles drop out of this view. Pick a source above to browse everything.'
                : 'This source has no articles in the current retention window.'}
            />
          </div>
        )}

        {visibleEntries.map(({ item, feedTitle, alsoIn }, index) => {
          const dayKey = rssItemDayKeyBlock(item.pubDate) ?? '__undated__'
          const previous = index > 0 ? visibleEntries[index - 1].item.pubDate : undefined
          const startsDay = index === 0 || (rssItemDayKeyBlock(previous ?? null) ?? '__undated__') !== dayKey
          const group = startsDay ? dayGroups.find(candidate => candidate.key === dayKey) : undefined
          return (
          <div key={item.id}>
          {group && (
            <div
              ref={node => registerDayHeader(group.key, node)}
              className="sticky top-0 z-[5] border-b border-border/40 bg-background px-4 py-1.5 text-label font-semibold text-muted-foreground"
            >
              {group.label}
            </div>
          )}
          <RssTimelineCardBlock
            item={item}
            feedTitle={feedTitle}
            alsoInLabel={rssAlsoInLabelBlock(alsoIn)}
            registerNode={registerCardNode}
            selectionMode={selectionMode}
            selected={selectedIds.has(item.id)}
            onSelect={() => toggleSelection(item.id)}
            onOpen={() => onOpen(item)}
            onViewed={() => handleViewed(item)}
            onMarkRead={() => handleMarkRead([item])}
            onUnmarkRead={() => handleUnmarkRead(item)}
            autoViewSuppressed={unmarkedIds.has(item.id)}
            onToggleSaved={() => onToggleSaved(item)}
          />
          </div>
          )
        })}

        {renderedCount < filteredEntries.length && <div ref={loadMoreRef} className="h-px" aria-label="Load more articles" />}

        {/* Feeds still arriving under an already-usable list. */}
        {stillLoading && filteredEntries.length > 0 && (
          <StateLineBlock kind="waiting" className="justify-center py-6">Fetching the other sources…</StateLineBlock>
        )}
      </div>
    </div>
  )
}

/** "Select" and the button that ends it take each other's place, both the last of the bar's row: the focus goes over with them. */
function useSelectingFocusBlock(isSelecting: boolean) {
  const bar = useRef<HTMLDivElement>(null)
  useFocusHandedOverBlock(isSelecting, () => bar.current?.firstElementChild?.querySelector<HTMLElement>('[aria-label="Select articles"], [aria-label="Leave selection mode"]'))
  return bar
}

/** The days there are stories of: one brings the timeline to it. */
function DayStripBlock({ groups, onPick, onClose }: { groups: RssTimelineDayGroupBlock[]; onPick: (group: RssTimelineDayGroupBlock) => void; onClose: () => void }) {
  return (
    <div
      role="group"
      aria-label="Days"
      onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); onClose() } }}
      className="flex gap-2 overflow-x-auto overscroll-x-contain border-t border-border/60 bg-background px-4 py-2.5 touch-pan-x [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
    >
      {groups.map(group => <ChipBlock key={group.key} count={group.count} onClick={() => { onClose(); onPick(group) }}>{group.label}</ChipBlock>)}
    </div>
  )
}
