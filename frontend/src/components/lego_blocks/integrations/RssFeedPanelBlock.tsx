import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Layers, ListFilter, Plus, Rss, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { PhoneLargeTitleBlock } from '@/components/lego_blocks/units/PhoneListBlock'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import OverflowMenuButtonBlock from '@/components/lego_blocks/units/ui/OverflowMenuButtonBlock'
import { EmptyStateBlock, ErrorStateBlock, LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import { useRssListChoicesBlock } from '@/components/lego_blocks/hooks/shared/useRssListChoicesBlock'
import { useRssPanelFocusBlock } from '@/components/lego_blocks/hooks/shared/useRssPanelFocusBlock'
import { useRssPanelFoldsBlock } from '@/components/lego_blocks/hooks/shared/useRssPanelFoldsBlock'
import { useRssPanelListBlock } from '@/components/lego_blocks/hooks/shared/useRssPanelListBlock'
import { useRssPanelRowsBlock } from '@/components/lego_blocks/hooks/shared/useRssPanelRowsBlock'
import { useRssPanelViewBlock } from '@/components/lego_blocks/hooks/shared/useRssPanelViewBlock'
import { useRssRemovalBlock, useRssRemovalPicksBlock } from '@/components/lego_blocks/hooks/shared/useRssRemovalBlock'
import {
  forgetRssItemBlock,
  markAllRssItemsReadBlock,
  markRssItemViewedBlock,
  markRssItemsReadBlock,
  removeRssItemsBlock,
  replaceRssItemBlock,
  setRssItemsReadBlock,
  toggleRssItemSavedBlock,
  toggleRssItemTagBlock,
  unmarkRssItemReadBlock,
  useRssFeedsBlock,
} from '@/components/lego_blocks/hooks/shared/useRssFeedsBlock'
import RssFeedPanelHeaderBlock from './RssFeedPanelHeaderBlock'
import { RssFeedSectionBlock, RssFeedTreeBlock } from './RssFeedTreeBlock'
import { RssDayListBlock, RssSourceFilterBlock, type RssThemeDigestEntryBlock } from './RssDayListBlock'
import RssPhoneListBlock from './RssPhoneListBlock'
import RssReadingBarBlock from './RssReadingBarBlock'
import { RssReadingListBlock, RssReadingSourcesBlock } from './RssReadingListBlock'
import RssReelsBlock from './RssReelsBlock'
import RssTimelineBlock from './RssTimelineBlock'
import RssUnreadInboxBlock from './RssUnreadInboxBlock'
import type { RssArticleNavStateBlock, RssFeedItemBlock, RssFeedResultBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { rssItemRemovableBlock } from '@/services/lego_blocks/units/rssRemovalBlock'
import { RSS_UNREAD_INBOX_ID_BLOCK, buildUnreadInboxItemsBlock, flattenRssDayRowsBlock, flattenVisibleRssRowsBlock, rssRowIdBlock, type RssViewModeBlock } from '@/services/lego_blocks/units/rssRowsBlock'
import { cn } from '@/lib/utils'

interface RssFeedPanelBlockProps {
  /** 'native': F9's look on a phone: a quiet header, plain counts, the list by day. 'reading': the same on the desktop, with
   *  the column of sources, a two-row bar and quieter rows (RssReadingListBlock). */
  appearance?: 'default' | 'native' | 'reading'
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
  /** Native: only the articles that arrived on this day (YYYY-MM-DD, local). */
  day?: string | null
  /**
   * Native: an article opened from elsewhere (the Overview's topics). The list
   * groups by theme, opens its day and its group, marks it, and scrolls to it.
   * A new `nonce` asks again for the same article.
   */
  focus?: { itemId: string; nonce: number } | null
  /**
   * Native, by theme: a theme's digest from the other sources opens beside the
   * list like an article (the caller draws it). Without this the digest shows
   * as a box under the theme's articles.
   */
  onOpenDigest?: (entry: RssThemeDigestEntryBlock) => void
  /** The digest open beside the list, to mark its row */
  activeDigestKey?: string | null
  /** The iPhone's list (RssPhoneListBlock): the page's large title, what the bar
   *  shows once it folds, the line under it, and entries of its own for the
   *  filter menu. Given, the panel draws the whole phone screen, title included. */
  phoneTitle?: { title: ReactNode; compactTitle?: ReactNode; below?: ReactNode; menuEntries?: ContextMenuEntryBlock[] }
}

export default function RssFeedPanelBlock({
  onOpenArticle,
  onClose,
  onNavStateChange,
  articleOpen,
  className,
  appearance = 'default',
  day = null,
  focus = null,
  onOpenDigest,
  activeDigestKey = null,
  phoneTitle,
}: RssFeedPanelBlockProps) {
  const native = appearance !== 'default'
  const reading = appearance === 'reading'
  const { layout } = useUILayoutBlock()
  const navigate = useNavigate()
  const phone = native && !reading && layout.mode === 'phone' && phoneTitle !== undefined
  const { viewMode, setViewMode, chooseViewMode, cycleViewMode, reelsAvailable, reelsFullBleed } = useRssPanelViewBlock({ phone, articleOpen: Boolean(articleOpen) })
  // Feed data, read state and every article mutation live in one module-level
  // store shared by every RSS surface — see useRssFeedsBlock.
  const { preferences, loading, refreshing, loadingFeedIds, sessionReadIds, hasFeedsConfigured, configError, refresh } = useRssFeedsBlock()
  const choices = useRssListChoicesBlock()
  const { readableTab, chooseReadableTab, unreadOnly: unreadChosen, toggleUnreadOnly, sourceFilter, chooseSourceFilter, groupBy, toggleGroupBy } = choices
  const [focusedFeedId, setFocusedFeedId] = useState<string | null>(null)
  // "Remove read articles" works on the list as it is narrowed now, and shows each one it
  // would take: Unread is off while it runs, and a timeline gives way to the list.
  const [viewBefore, setViewBefore] = useState<RssViewModeBlock | null>(null)
  const endRemoval = useCallback(() => {
    setViewBefore(null)
    if (viewBefore) setViewMode(viewBefore)
  }, [viewBefore, setViewMode])
  const removal = useRssRemovalBlock([day, native && readableTab, focusedFeedId, native && sourceFilter.join(',')].join('|'), endRemoval)
  const deleteMode = removal.active
  const list = useRssPanelListBlock({ native, reading, day, focusedFeedId, removing: deleteMode, choices })
  const { unreadOnly, dayMode, byTheme, feeds, visibleFeeds, inboxFeeds, filteredInboxFeeds, groupTree, columnSources, chosenSources, dayInbox, dayTotals, listed, totalUnread } = list
  const folds = useRssPanelFoldsBlock({ dayMode, dayInbox, feeds, preferences })
  const { expandedFeedIds, toggleFeedExpanded, expandedGroupIds, toggleGroupExpanded, foldedSources, toggleSourceFolded, foldedDays, toggleDayFolded, anythingExpanded, toggleExpandAll } = folds

  const { picks: pendingDeleteIds, toggle: togglePick } = useRssRemovalPicksBlock(removal, listed)
  const startRemoval = () => {
    if (!dayMode && !visibleFeeds.some(feed => feed.items.some(rssItemRemovableBlock))) return
    if (viewMode === 'timeline') { setViewBefore(viewMode); setViewMode('compact') }
    removal.start()
  }
  const confirmRemoval = () => {
    removeRssItemsBlock([...pendingDeleteIds])
    removal.end()
  }

  // Memoised so the rows' click handler keeps a stable identity: a fresh `[]`
  // each render re-rendered the whole list.
  const presetTags = useMemo(() => preferences?.presetTags ?? [], [preferences])
  const tagColors = useMemo(() => preferences?.tagColors ?? {}, [preferences])

  // The other copies of each story shown in the day inbox, by the lead's id:
  // reading the lead marks them read too, so the story does not come back.
  const storyOthersRef = useRef(new Map<string, RssFeedItemBlock[]>())
  const replaceWithStoryBlock = useCallback((updated: RssFeedItemBlock) => {
    replaceRssItemBlock(updated)
    const others = storyOthersRef.current.get(updated.id)
    if (updated.read && others?.some(other => !other.read)) setRssItemsReadBlock(others.filter(other => !other.read), true)
  }, [])
  useEffect(() => {
    const map = new Map<string, RssFeedItemBlock[]>()
    for (const day of dayInbox) for (const source of day.sources) for (const story of source.stories) {
      if (story.others.length > 0) map.set(story.lead.item.id, story.others.map(other => other.item))
    }
    storyOthersRef.current = map
  }, [dayInbox])
  const openArticle = useCallback((item: RssFeedItemBlock, onGone: () => void) => onOpenArticle(
    item,
    replaceWithStoryBlock,
    () => {
      forgetRssItemBlock(item.id)
      onGone()
    },
    presetTags,
    tagColors,
  ), [onOpenArticle, presetTags, tagColors, replaceWithStoryBlock])

  const unreadInboxEntries = useMemo(
    () => buildUnreadInboxItemsBlock(inboxFeeds, sessionReadIds),
    [inboxFeeds, sessionReadIds],
  )
  const unreadInboxExpanded = expandedFeedIds.has(RSS_UNREAD_INBOX_ID_BLOCK)
  // The inbox merges every source, so it only makes sense in the all-feeds view.
  const showUnreadInbox = !focusedFeedId && !deleteMode && unreadInboxEntries.length > 0

  // The Explorer's panel draws the tree of groups, or the feeds alone where there are none or one is chosen
  const grouped = Boolean(preferences && preferences.groups.length > 0 && !focusedFeedId)
  const rows = useMemo(() => (dayMode
    ? flattenRssDayRowsBlock(dayInbox, foldedDays, foldedSources)
    : flattenVisibleRssRowsBlock({
      // Native lists filter by Unread instead of offering the merged row
      unreadInbox: showUnreadInbox && !native
        ? { expanded: unreadInboxExpanded, itemIds: unreadInboxEntries.map(entry => entry.item.id) }
        : null,
      tree: grouped ? groupTree : null,
      feeds: grouped ? feeds : visibleFeeds,
      expandedFeedIds,
      expandedGroupIds,
    })), [
    native, showUnreadInbox, unreadInboxExpanded, unreadInboxEntries,
    grouped, groupTree, feeds, visibleFeeds, expandedFeedIds, expandedGroupIds,
    dayMode, dayInbox, foldedDays, foldedSources,
  ])
  const { selectedItemId, registerItemButton, handleItemClick, handleItemKeyDown, handleDigestKeyDown, showRow } = useRssPanelRowsBlock({
    rows, feeds, removing: deleteMode, onPick: togglePick, onOpen: openArticle, articleOpen, onNavStateChange,
  })
  useRssPanelFocusBlock({ focus, choices, list, folds, showRow })

  if (loading) {
    return (
      <div className={cn('h-full', className)}><LoadingStateBlock shape="pane" label="Reading your feeds" /></div>
    )
  }

  if (!hasFeedsConfigured && feeds.length === 0) {
    return (
      <div className={cn('flex h-full flex-col', phone && 'bg-background', className)}>
        {phone && phoneTitle && <PhoneLargeTitleBlock title={phoneTitle.title} />}
        {configError
          ? <ErrorStateBlock fill title="Your feeds could not be read" description={configError} onRetry={() => { void refresh() }} />
          : <EmptyStateBlock fill icon={Rss} title="No feeds yet" description="Follow a site or a blog and its new articles show up here." action={{ label: 'Add a feed', icon: Plus, onClick: () => navigate('/settings?tab=rss') }} />}
      </div>
    )
  }

  const timeline = (timelineFeeds: RssFeedResultBlock[]) => (
    <RssTimelineBlock
      feeds={timelineFeeds}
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
    const failed = chosenSources.length === 1 ? columnSources.find(source => source.feedId === chosenSources[0] && source.error) : undefined
    const empty = failed ? `${failed.name} is not loading: ${failed.error}`
      : loadingFeedIds.size > 0 ? 'Fetching the stories…'
        : unreadOnly ? 'Nothing unread here. Turn Unread off to see what you have read.' : 'No stories here.'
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
            sourcePicker={<RssSourceFilterBlock chip options={columnSources.map(source => ({ feedId: source.feedId, title: source.name }))} chosen={chosenSources} onChange={chooseSourceFilter} />}
            anythingOpen={anythingExpanded}
            onToggleAll={viewMode === 'compact' ? toggleExpandAll : undefined}
            viewMode={viewMode}
            onToggleViewMode={cycleViewMode}
            onMarkAllRead={() => markAllRssItemsReadBlock()}
            onStartRemoval={startRemoval}
            refreshing={refreshing}
            onRefresh={refresh}
            removal={deleteMode ? { picked: pendingDeleteIds.size, any: listed.some(rssItemRemovableBlock), onConfirm: confirmRemoval, onCancel: removal.end } : null}
          />
          {viewMode === 'timeline' ? timeline(filteredInboxFeeds) : (
            <RssReadingListBlock
              days={dayInbox}
              dayTotals={dayTotals}
              byTheme={byTheme}
              empty={empty}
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
              scrollKey={`${day}|${readableTab}|${chosenSources.join(',')}`}
            />
          )}
        </section>
      </div>
    )
  }

  // The iPhone: everything the bar's rows held, named, in one menu
  const phoneFilterEntries: ContextMenuEntryBlock[] = !phone ? [] : [
    { key: 'readable', label: 'Readable', checked: readableTab === 'readable', onClick: () => chooseReadableTab('readable') },
    { key: 'other', label: 'Other', checked: readableTab === 'other', onClick: () => chooseReadableTab('other') },
    { key: 's1', kind: 'separator' },
    { key: 'unread', label: 'Unread only', checked: unreadChosen, onClick: toggleUnreadOnly },
    ...(viewMode === 'compact' ? [{ key: 'theme', label: 'Group by theme', checked: groupBy === 'themes', onClick: toggleGroupBy }] : []),
    { key: 's2', kind: 'separator' },
    { key: 'list', label: 'List', checked: viewMode === 'compact', onClick: () => chooseViewMode('compact') },
    { key: 'cards', label: 'Cards', checked: viewMode === 'timeline', onClick: () => chooseViewMode('timeline') },
    ...(reelsAvailable ? [{ key: 'reels', label: 'Reels', checked: viewMode === 'reels', onClick: () => chooseViewMode('reels') }] : []),
    { key: 's3', kind: 'separator' },
    // The list refreshes by a pull; the cards and reels have no top to pull
    ...(viewMode !== 'compact' ? [{ key: 'refresh', label: refreshing ? 'Refreshing…' : 'Refresh', disabled: refreshing, onClick: refresh }] : []),
    { key: 'all-read', label: 'Mark all read', onClick: () => markAllRssItemsReadBlock(focusedFeedId ?? undefined) },
    { key: 'remove', label: 'Remove read articles', destructive: true, onClick: startRemoval },
    ...(phoneTitle?.menuEntries?.length ? [{ key: 's4', kind: 'separator' as const }, ...phoneTitle.menuEntries] : []),
  ]
  const phoneFilterOn = readableTab === 'other' || unreadChosen || groupBy === 'themes'
  if (phone && phoneTitle && dayMode && viewMode === 'compact') {
    return (
      <div className={cn('h-full min-h-0', className)}>
        <RssPhoneListBlock
          days={dayInbox}
          byTheme={byTheme}
          title={phoneTitle.title}
          compactTitle={phoneTitle.compactTitle}
          below={phoneTitle.below}
          chips={inboxFeeds.filter(feed => feed.items.length > 0).map(feed => ({ feedId: feed.feedId, title: feed.feedTitle.replace(/\s*\(.*\)$/, ''), unread: feed.items.filter(item => !item.read).length }))}
          chosen={sourceFilter}
          onChoose={chooseSourceFilter}
          filterEntries={phoneFilterEntries}
          filterOn={phoneFilterOn}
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
      {phone && phoneTitle && !reelsFullBleed && (
        <div className="flex h-11 shrink-0 items-center gap-2 border-b-[0.5px] border-border/60 px-4">
          <span className="min-w-0 flex-1 truncate text-section font-semibold">{phoneTitle.compactTitle ?? phoneTitle.title}</span>
          <OverflowMenuButtonBlock entries={phoneFilterEntries} title="Filter and view" icon={ListFilter} on={phoneFilterOn} className="ltm-touch-target rounded-full !p-1.5 !text-link [&_svg]:h-5 [&_svg]:w-5" />
        </div>
      )}
      {!reelsFullBleed && !phone && <RssFeedPanelHeaderBlock
        native={native}
        title={focusedFeedId ? (feeds.find(f => f.feedId === focusedFeedId)?.feedTitle ?? 'Feed') : 'RSS Feeds'}
        onClose={onClose}
        onRefresh={refresh}
        refreshing={refreshing}
        totalUnread={viewMode === 'reels' ? undefined : totalUnread}
        onMarkAllRead={viewMode === 'reels' ? undefined : () => markAllRssItemsReadBlock(focusedFeedId ?? undefined)}
        deleteMode={deleteMode}
        pendingDeleteCount={pendingDeleteIds.size}
        onEnterDeleteMode={viewMode === 'reels' ? undefined : startRemoval}
        onConfirmDelete={confirmRemoval}
        onCancelDeleteMode={removal.end}
        focusedFeedId={focusedFeedId}
        onClearFocus={() => setFocusedFeedId(null)}
        viewMode={viewMode}
        onToggleViewMode={cycleViewMode}
        readableTab={native ? readableTab : undefined}
        onChooseReadableTab={native ? chooseReadableTab : undefined}
        unreadOnly={native ? unreadOnly : undefined}
        onToggleUnreadOnly={native ? toggleUnreadOnly : undefined}
        anythingExpanded={anythingExpanded}
        onToggleExpandAll={native ? toggleExpandAll : undefined}
        sourceFilter={dayMode && viewMode === 'compact'
          ? (
            <>
              <ChipBlock
                size="sm"
                on={groupBy === 'themes'}
                onClick={toggleGroupBy}
                title={groupBy === 'themes' ? 'Grouped by theme, as the AI sorted the news (click to group by source)' : 'Group by theme, as the AI sorted the news'}
              >
                By theme
              </ChipBlock>
              <RssSourceFilterBlock options={inboxFeeds.map(feed => ({ feedId: feed.feedId, title: feed.feedTitle }))} chosen={sourceFilter} onChange={chooseSourceFilter} />
            </>
          )
          : undefined}
      />}

      {/* Delete-mode hint */}
      {deleteMode && (
        <div className="shrink-0 border-b border-destructive-vivid/20 bg-destructive-vivid/5 px-3 py-1.5 text-caption text-destructive-strong">
          {pendingDeleteIds.size === 0
            ? 'Nothing selected. Tap an article to pick it, or cancel.'
            : `${pendingDeleteIds.size} article${pendingDeleteIds.size === 1 ? '' : 's'} selected. Tap any to deselect, then tap trash to delete.`}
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
      ) : viewMode === 'timeline' ? timeline(inboxFeeds) : <div className="min-h-0 flex-1 overflow-y-auto">
        {showUnreadInbox && !native && (
          <RssUnreadInboxBlock
            entries={unreadInboxEntries}
            expanded={unreadInboxExpanded}
            onToggle={() => toggleFeedExpanded(RSS_UNREAD_INBOX_ID_BLOCK)}
            selectedItemId={selectedItemId}
            handleItemClick={handleItemClick}
            onItemKeyDown={handleItemKeyDown}
            registerItemButton={registerItemButton}
            tagColors={tagColors}
          />
        )}

        {dayMode && (
          <RssDayListBlock
            days={dayInbox}
            dayTotals={dayTotals}
            foldedDays={foldedDays}
            toggleDayFolded={toggleDayFolded}
            foldedSources={foldedSources}
            toggleSourceFolded={toggleSourceFolded}
            onSourceFilter={chooseSourceFilter}
            selectedItemId={selectedItemId}
            pendingDeleteIds={deleteMode ? pendingDeleteIds : null}
            handleItemClick={handleItemClick}
            onItemKeyDown={handleItemKeyDown}
            registerItemButton={registerItemButton}
            tagColors={tagColors}
            onOpenDigest={onOpenDigest}
            onDigestKeyDown={handleDigestKeyDown}
            activeDigestKey={activeDigestKey}
          />
        )}
        {/* Group tree rendering */}
        {!dayMode && grouped && (
          <RssFeedTreeBlock
            tree={groupTree}
            feedResults={feeds}
            loadingFeedIds={loadingFeedIds}
            expandedFeedIds={expandedFeedIds}
            expandedGroupIds={expandedGroupIds}
            toggleFeedCollapsed={toggleFeedExpanded}
            toggleGroupCollapsed={toggleGroupExpanded}
            setFocusedFeedId={setFocusedFeedId}
            deleteMode={deleteMode}
            selectedItemId={selectedItemId}
            pendingDeleteIds={pendingDeleteIds}
            handleItemClick={handleItemClick}
            onItemKeyDown={handleItemKeyDown}
            registerItemButton={registerItemButton}
            tagColors={tagColors}
            depth={0}
          />
        )}
        {/* Flat rendering (no groups or focused on single feed) */}
        {!dayMode && !grouped && visibleFeeds.map(feed => (
          <RssFeedSectionBlock
            key={feed.feedId}
            feed={feed}
            loading={loadingFeedIds.has(feed.feedId)}
            collapsed={!expandedFeedIds.has(feed.feedId)}
            toggleCollapsed={toggleFeedExpanded}
            setFocusedFeedId={setFocusedFeedId}
            deleteMode={deleteMode}
            selectedItemId={selectedItemId}
            pendingDeleteIds={pendingDeleteIds}
            handleItemClick={handleItemClick}
            onItemKeyDown={handleItemKeyDown}
            registerItemButton={registerItemButton}
            tagColors={tagColors}
            depth={0}
          />
        ))}
      </div>}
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
