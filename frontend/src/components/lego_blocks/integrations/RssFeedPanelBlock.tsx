import { useCallback, useMemo, type ReactNode } from 'react'
import { Layers, ListFilter, Rss, X } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { PhoneLargeTitleBlock } from '@/components/lego_blocks/units/PhoneListBlock'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import OverflowMenuButtonBlock from '@/components/lego_blocks/units/ui/OverflowMenuButtonBlock'
import { EmptyStateBlock, ErrorStateBlock, LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { useRssListChoicesBlock } from '@/components/lego_blocks/hooks/shared/useRssListChoicesBlock'
import { useRssPanelFocusBlock } from '@/components/lego_blocks/hooks/shared/useRssPanelFocusBlock'
import { useRssPanelDaysBlock, type RssPanelDaysBlock } from '@/components/lego_blocks/hooks/shared/useRssPanelDaysBlock'
import { useRssPanelFoldsBlock } from '@/components/lego_blocks/hooks/shared/useRssPanelFoldsBlock'
import { useRssPanelListBlock } from '@/components/lego_blocks/hooks/shared/useRssPanelListBlock'
import { useRssPanelRowsBlock } from '@/components/lego_blocks/hooks/shared/useRssPanelRowsBlock'
import { useRssPanelViewBlock } from '@/components/lego_blocks/hooks/shared/useRssPanelViewBlock'
import { useRssStoryCopiesBlock } from '@/components/lego_blocks/hooks/shared/useRssStoryCopiesBlock'
import { rssPhoneFilterEntriesBlock } from '@/components/lego_blocks/units/rssPhoneFilterBlock'
import { useRssRemovalBlock, useRssRemovalPicksBlock } from '@/components/lego_blocks/hooks/shared/useRssRemovalBlock'
import {
  forgetRssItemBlock,
  markAllRssItemsReadBlock,
  markRssItemViewedBlock,
  markRssItemsReadBlock,
  removeRssItemsBlock,
  setRssItemsReadBlock,
  toggleRssItemSavedBlock,
  toggleRssItemTagBlock,
  unmarkRssItemReadBlock,
  useRssFeedsBlock,
} from '@/components/lego_blocks/hooks/shared/useRssFeedsBlock'
import { RssSourceFilterBlock, type RssThemeDigestEntryBlock } from './RssDayListBlock'
import RssFollowFieldBlock from './RssFollowFieldBlock'
import RssPhoneListBlock from './RssPhoneListBlock'
import RssReadingBarBlock from './RssReadingBarBlock'
import { RssReadingListBlock, RssReadingSourcesBlock } from './RssReadingListBlock'
import RssReelsBlock from './RssReelsBlock'
import RssTimelineBlock from './RssTimelineBlock'
import type { RssArticleNavStateBlock, RssFeedItemBlock, RssFeedResultBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { rssItemRemovableBlock } from '@/services/lego_blocks/units/rssRemovalBlock'
import { flattenRssDayRowsBlock, rssRowIdBlock } from '@/services/lego_blocks/units/rssRowsBlock'
import { cn } from '@/lib/utils'

interface RssFeedPanelBlockProps {
  /** 'native': the iPhone's Feed (RssPhoneListBlock). 'reading': the desktop's and iPad's, with the column of sources, a two-row
   *  bar and quiet rows (RssReadingListBlock). */
  appearance: 'native' | 'reading'
  onOpenArticle: (
    item: RssFeedItemBlock,
    onItemUpdate: (updated: RssFeedItemBlock) => void,
    onItemRemove: () => void,
    presetTags: string[],
    tagColors: Record<string, string>,
  ) => void
  onClose: () => void
  /** Emits whenever the open article or the surrounding queue changes; null
   *  when no article is open. */
  onNavStateChange?: (nav: RssArticleNavStateBlock | null) => void
  /** True while the reader is showing an article. The panel then stops claiming
   *  ↑/↓, because in that mode those keys scroll the article body — only the
   *  owner of the reader knows when it closed, so this can't be derived here. */
  articleOpen?: boolean
  className?: string
  /** Only the articles that arrived on this day (YYYY-MM-DD, local). */
  day?: string | null
  /** Every day under one another in place of `day`, where the panel stands as a list; cards keep to `day`. */
  allDays?: boolean
  /** With `allDays`: the days, for the page's title, whenever they change; and whether the panel stands as a list, which alone can show all. It stays the same function. */
  onDays?: (days: RssPanelDaysBlock | null, isList: boolean) => void
  /**
   * An article opened from elsewhere (the Overview's topics). The list
   * groups by theme, opens its day and its group, marks it, and scrolls to it.
   * A new `nonce` asks again for the same article.
   */
  focus?: { itemId: string; nonce: number } | null
  /**
   * By theme: a theme's digest from the other sources opens beside the list
   * like an article (the caller draws it).
   */
  onOpenDigest?: (entry: RssThemeDigestEntryBlock) => void
  /** The digest open beside the list, to mark its row */
  activeDigestKey?: string | null
  /** The iPhone's list (RssPhoneListBlock): the page's large title, what the bar
   *  shows once it folds, the line under it, and entries of its own for the
   *  filter menu. The panel draws the whole phone screen, title included. */
  phoneTitle?: { title: ReactNode; compactTitle?: ReactNode; below?: ReactNode; menuEntries?: ContextMenuEntryBlock[] }
}

export default function RssFeedPanelBlock({
  onOpenArticle,
  onClose,
  onNavStateChange,
  articleOpen,
  className,
  appearance,
  day: oneDay = null,
  allDays = false,
  onDays,
  focus = null,
  onOpenDigest,
  activeDigestKey = null,
  phoneTitle = { title: 'Feed' },
}: RssFeedPanelBlockProps) {
  const reading = appearance === 'reading'
  const view = useRssPanelViewBlock({ phone: !reading, articleOpen: Boolean(articleOpen) })
  const { cycleViewMode, reelsFullBleed } = view
  const day = allDays && view.viewMode === 'compact' ? null : oneDay
  // Feed data, read state and every article mutation live in one module-level
  // store shared by every RSS surface — see useRssFeedsBlock.
  const { preferences, loading, refreshing, loadingFeedIds, hasFeedsConfigured, configError, refresh } = useRssFeedsBlock()
  const choices = useRssListChoicesBlock()
  const { readableTab, chooseReadableTab, unreadOnly: unreadChosen, toggleUnreadOnly, sourceFilter, chooseSourceFilter, groupBy, toggleGroupBy } = choices
  // "Remove read articles" works on the list as it is narrowed now, and shows each one it would take: Unread is off
  // while it runs, and the list stands where cards were, which have no place for its two answers. Choosing a source,
  // a side, a day or a view is another list, and ends it.
  const removal = useRssRemovalBlock([day, readableTab, sourceFilter.join(','), view.viewMode].join('|'))
  const deleteMode = removal.active
  const viewMode = deleteMode ? 'compact' : view.viewMode
  const list = useRssPanelListBlock({ reading, day, removing: deleteMode, choices })
  const { unreadOnly, byTheme, feeds, inboxFeeds, filteredInboxFeeds, columnSources, chosenSources, dayInbox, dayTotals, listed } = list
  const folds = useRssPanelFoldsBlock(dayInbox, list.reached.later)
  const { foldedSources, toggleSourceFolded, foldedDays, toggleDayFolded, anythingExpanded, toggleExpandAll } = folds
  const ofDays = useRssPanelDaysBlock({ isList: view.viewMode === 'compact', isAll: allDays && day === null, list, folds, onDays })

  const { picks: pendingDeleteIds, toggle: togglePick } = useRssRemovalPicksBlock(removal, listed)
  const confirmRemoval = () => {
    removeRssItemsBlock([...pendingDeleteIds])
    removal.end()
  }

  const { presetTags, tagColors } = useTagChoices(preferences)

  const replaceWithStory = useRssStoryCopiesBlock(dayInbox)
  const openArticle = useCallback((item: RssFeedItemBlock, onGone: () => void) => onOpenArticle(
    item,
    replaceWithStory,
    () => {
      forgetRssItemBlock(item.id)
      onGone()
    },
    presetTags,
    tagColors,
  ), [onOpenArticle, presetTags, tagColors, replaceWithStory])

  const rows = useMemo(() => flattenRssDayRowsBlock(dayInbox, foldedDays, foldedSources), [dayInbox, foldedDays, foldedSources])
  const { selectedItemId, registerItemButton, handleItemClick, handleItemKeyDown, handleDigestKeyDown, showRow } = useRssPanelRowsBlock({
    rows, feeds, removing: deleteMode, onPick: togglePick, onOpen: openArticle, articleOpen, onNavStateChange,
  })
  useRssPanelFocusBlock({ focus, choices, list, folds, showRow })

  if (loading) return <div className={cn('h-full', className)}><LoadingStateBlock shape="pane" label="Reading your feeds" /></div>

  if (!hasFeedsConfigured && feeds.length === 0) return <NoFeeds title={reading ? null : phoneTitle.title} error={configError} onRetry={() => { void refresh() }} className={className} />

  const timeline = (timelineFeeds: RssFeedResultBlock[]) => (
    <RssTimelineBlock
      feeds={timelineFeeds}
      sourcesListed={reading}
      loadingFeedIds={loadingFeedIds}
      refreshing={refreshing}
      onRefresh={refresh}
      onOpen={(item) => handleItemClick(item, rssRowIdBlock('__timeline__', item.id))}
      onViewed={markRssItemViewedBlock}
      onMarkRead={markRssItemsReadBlock}
      onUnmarkRead={unmarkRssItemReadBlock}
      onToggleSaved={toggleRssItemSavedBlock}
    />
  )

  if (reading) {
    // With one source there is nothing to choose: what is wrong with it is why there is nothing here.
    const only = chosenSources.length === 1 ? chosenSources[0] : columnSources.length === 1 ? columnSources[0].feedId : null
    const failed = columnSources.find(source => source.feedId === only && source.error)
    return (
      <div className={cn('grid h-full min-h-0 grid-cols-[minmax(160px,196px)_minmax(320px,1fr)] [@container(max-width:700px)]:grid-cols-[minmax(0,1fr)]', className)}>
        <RssReadingSourcesBlock sources={columnSources} chosen={chosenSources} onChange={chooseSourceFilter} />
        <section aria-label="Stories" className="flex min-h-0 min-w-0 flex-col">
          <RssReadingBarBlock
            readableTab={readableTab}
            onChooseReadableTab={chooseReadableTab}
            unreadOnly={unreadOnly}
            onToggleUnreadOnly={toggleUnreadOnly}
            byTheme={viewMode === 'compact' ? byTheme : null}
            onToggleByTheme={toggleGroupBy}
            sourcePicker={<RssSourceFilterBlock options={columnSources.map(source => ({ feedId: source.feedId, title: source.name }))} chosen={chosenSources} onChange={chooseSourceFilter} />}
            anythingOpen={anythingExpanded}
            onToggleAll={viewMode === 'compact' ? toggleExpandAll : undefined}
            viewMode={viewMode}
            onToggleViewMode={cycleViewMode}
            onMarkAllRead={() => markAllRssItemsReadBlock()}
            onStartRemoval={removal.start}
            refreshing={refreshing}
            onRefresh={refresh}
            removal={deleteMode ? { picked: pendingDeleteIds.size, any: listed.some(rssItemRemovableBlock), onConfirm: confirmRemoval, onCancel: removal.end } : null}
          />
          {viewMode === 'timeline' ? timeline(filteredInboxFeeds) : (
            <RssReadingListBlock
              days={dayInbox}
              {...ofDays}
              dayTotals={dayTotals}
              byTheme={byTheme}
              empty={emptyWords(failed, loadingFeedIds.size > 0, unreadOnly)}
              foldedDays={foldedDays}
              toggleDayFolded={toggleDayFolded}
              foldedSources={foldedSources}
              toggleSourceFolded={toggleSourceFolded}
              onSourceFilter={chosenSources.length === 1 ? undefined : chooseSourceFilter}
              selectedItemId={activeDigestKey ? null : selectedItemId}
              pendingDeleteIds={deleteMode ? pendingDeleteIds : null}
              handleItemClick={handleItemClick}
              onItemKeyDown={handleItemKeyDown}
              registerItemButton={registerItemButton}
              tagColors={tagColors}
              onOpenDigest={onOpenDigest}
              onDigestKeyDown={handleDigestKeyDown}
              activeDigestKey={activeDigestKey}
              articleOpen={Boolean(articleOpen)}
              scrollKey={`${day}|${readableTab}|${chosenSources.join(',')}`}
            />
          )}
        </section>
      </div>
    )
  }

  const filterEntries = rssPhoneFilterEntriesBlock({ choices, view, refreshing, onRefresh: refresh, onStartRemoval: removal.start, more: phoneTitle.menuEntries })
  const filterOn = readableTab === 'other' || unreadChosen || groupBy === 'themes'
  if (viewMode === 'compact') {
    return (
      <div className={cn('h-full min-h-0', className)}>
        <RssPhoneListBlock
          days={dayInbox}
          {...ofDays}
          byTheme={byTheme}
          title={phoneTitle.title}
          compactTitle={phoneTitle.compactTitle}
          below={phoneTitle.below}
          chips={inboxFeeds.filter(feed => feed.items.length > 0).map(feed => ({ feedId: feed.feedId, title: feed.feedTitle.replace(/\s*\(.*\)$/, ''), unread: feed.items.filter(item => !item.read).length }))}
          chosen={sourceFilter}
          onChoose={chooseSourceFilter}
          filterEntries={filterEntries}
          filterOn={filterOn}
          onOpen={handleItemClick}
          presetTags={presetTags}
          onRefresh={refresh}
          refreshing={refreshing} loading={loadingFeedIds.size > 0}
          removal={deleteMode ? { picks: pendingDeleteIds, onToggle: (item) => togglePick(item.id), onConfirm: confirmRemoval, onCancel: removal.end } : null}
          onOpenDigest={onOpenDigest}
        />
      </div>
    )
  }

  return (
    <div className={cn('flex h-full flex-col', className)}>
      {!reelsFullBleed && (
        <div className="flex h-11 shrink-0 items-center gap-2 border-b-[0.5px] border-border/60 px-4">
          <span className="min-w-0 flex-1 truncate text-section font-semibold">{phoneTitle.compactTitle ?? phoneTitle.title}</span>
          <OverflowMenuButtonBlock entries={filterEntries} title="Filter and view" icon={ListFilter} on={filterOn} className="ltm-touch-target rounded-full !p-1.5 !text-link [&_svg]:h-5 [&_svg]:w-5" />
        </div>
      )}

      {viewMode === 'reels' ? (
        <RssReelsBlock
          feeds={inboxFeeds}
          loadingFeedIds={loadingFeedIds}
          presetTags={presetTags}
          tagColors={tagColors}
          onOpen={(item) => handleItemClick(item, rssRowIdBlock('__reels__', item.id))}
          onMarkRead={(items) => setRssItemsReadBlock(items, true)}
          onUnmarkRead={(item) => setRssItemsReadBlock([item], false)}
          onToggleSaved={toggleRssItemSavedBlock}
          onToggleTag={toggleRssItemTagBlock}
          fullBleed={reelsFullBleed}
          headerActions={reelsFullBleed ? <RssReelsActions onCycleView={cycleViewMode} onRefresh={refresh} refreshing={refreshing} onClose={onClose} /> : undefined}
        />
      ) : timeline(inboxFeeds)}
    </div>
  )
}

/** Memoised so the rows' click handler keeps a stable identity: a fresh `[]` each render re-rendered the whole list. */
function useTagChoices(preferences: ReturnType<typeof useRssFeedsBlock>['preferences']) {
  return useMemo(() => ({ presetTags: preferences?.presetTags ?? [], tagColors: preferences?.tagColors ?? {} }), [preferences])
}

/** What a list without a story says. */
const emptyWords = (failed: { name: string; error?: string | null } | undefined, isFetching: boolean, isUnreadOnly: boolean): string =>
  (failed ? `${failed.name} is not loading: ${failed.error}`
    : isFetching ? 'Fetching the stories…'
      : isUnreadOnly ? 'Nothing unread here. Turn Unread off to see what you have read.' : 'No stories here.')

/** Nothing is followed yet, with the field to follow the first one; or the feeds could not be read, which is not the same. */
function NoFeeds({ title, error, onRetry, className }: { /** The iPhone's large title. */ title: ReactNode; error: string | null; onRetry: () => void; className?: string }) {
  return (
    <div className={cn('flex h-full flex-col', title !== null && 'bg-background', className)}>
      {title !== null && <PhoneLargeTitleBlock title={title} />}
      {error ? <ErrorStateBlock fill title="Your feeds could not be read" description={error} onRetry={onRetry} /> : (
        <EmptyStateBlock fill icon={Rss} title="No feeds yet" description="Follow a site or a blog and its new articles show up here.">
          <RssFollowFieldBlock className="mt-1 w-full max-w-[420px]" />
        </EmptyStateBlock>
      )}
    </div>
  )
}

/** The bar's buttons, floating over the reels where these take the whole screen. */
function RssReelsActions({ onCycleView, onRefresh, refreshing, onClose }: {
  onCycleView: () => void
  onRefresh: () => void
  refreshing: boolean
  onClose: () => void
}) {
  return (
    <>
      <button
        type="button"
        onClick={onCycleView}
        className="ltm-touch-target shrink-0 rounded-full p-2 text-white/85 hover:bg-white/10 hover:text-white"
        title="Use compact feed view"
      >
        <Layers className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={onRefresh}
        disabled={refreshing}
        className="ltm-touch-target shrink-0 rounded-full p-2 text-white/85 hover:bg-white/10 hover:text-white disabled:opacity-40"
        title="Refresh feeds"
      >
        <APP_ICONS.refresh className={cn('h-4 w-4', refreshing && 'animate-spin')} />
      </button>
      <button
        type="button"
        onClick={onClose}
        className="ltm-touch-target shrink-0 rounded-full p-2 text-white/85 hover:bg-white/10 hover:text-white"
        title="Close the feed"
      >
        <X className="h-4 w-4" />
      </button>
    </>
  )
}
