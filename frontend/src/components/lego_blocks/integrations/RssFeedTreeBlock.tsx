// The feed panel's folders and sources, each source opening to its articles.

import { useMemo, type KeyboardEvent } from 'react'
import { ChevronDown, ChevronRight, FolderOpen, Rss } from 'lucide-react'
import RssFeedItemRowBlock from './RssFeedItemRowBlock'
import SidebarGroupHeaderBlock from '@/components/lego_blocks/units/ui/SidebarGroupHeaderBlock'
import type { RssFeedGroupTreeNodeBlock, RssFeedItemBlock, RssFeedResultBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { rssRowIdBlock } from '@/services/lego_blocks/units/rssRowsBlock'
import { SpinnerBlock } from '@/components/lego_blocks/units/ui/SpinnerBlock'
import { StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'

// ---------------------------------------------------------------------------
// Group tree renderer — recursive component for nested feed groups
// ---------------------------------------------------------------------------

export function RssFeedTreeBlock({
  tree,
  feedResults,
  loadingFeedIds,
  expandedFeedIds,
  expandedGroupIds,
  toggleFeedCollapsed,
  toggleGroupCollapsed,
  setFocusedFeedId,
  deleteMode,
  selectedItemId,
  pendingDeleteIds,
  handleItemClick,
  onItemKeyDown,
  registerItemButton,
  tagColors,
  depth,
}: {
  tree: RssFeedGroupTreeNodeBlock[]
  feedResults: RssFeedResultBlock[]
  loadingFeedIds: Set<string>
  expandedFeedIds: Set<string>
  expandedGroupIds: Set<string>
  toggleFeedCollapsed: (feedId: string) => void
  toggleGroupCollapsed: (groupId: string) => void
  setFocusedFeedId: (id: string | null) => void
  deleteMode: boolean
  selectedItemId: string | null
  pendingDeleteIds: Set<string>
  handleItemClick: (item: RssFeedItemBlock, rowId: string) => void
  onItemKeyDown: (rowId: string, event: KeyboardEvent<HTMLButtonElement>) => void
  registerItemButton: (rowId: string, node: HTMLButtonElement | null) => void
  tagColors: Record<string, string>
  depth: number
}) {
  const feedResultMap = useMemo(() => {
    const map = new Map<string, RssFeedResultBlock>()
    for (const f of feedResults) map.set(f.feedId, f)
    return map
  }, [feedResults])

  return (
    <>
      {tree.map(node => {
        // Root node (group === null) — just render its feeds and children
        if (!node.group) {
          return (
            <div key="__root__">
              {node.feeds.map(feedConfig => {
                const feed = feedResultMap.get(feedConfig.id)
                if (!feed) return null
                return (
                  <RssFeedSectionBlock
                    key={feed.feedId}
                    feed={feed}
                    loading={loadingFeedIds.has(feed.feedId)}
                    collapsed={!expandedFeedIds.has(feed.feedId)}
                    toggleCollapsed={toggleFeedCollapsed}
                    setFocusedFeedId={setFocusedFeedId}
                    deleteMode={deleteMode}
                    selectedItemId={selectedItemId}
                    pendingDeleteIds={pendingDeleteIds}
                    handleItemClick={handleItemClick}
                    onItemKeyDown={onItemKeyDown}
                    registerItemButton={registerItemButton}
                    tagColors={tagColors}
                    depth={depth}
                  />
                )
              })}
              {node.children.length > 0 && (
                <RssFeedTreeBlock
                  tree={node.children}
                  feedResults={feedResults}
                  loadingFeedIds={loadingFeedIds}
                  expandedFeedIds={expandedFeedIds}
                  expandedGroupIds={expandedGroupIds}
                  toggleFeedCollapsed={toggleFeedCollapsed}
                  toggleGroupCollapsed={toggleGroupCollapsed}
                  setFocusedFeedId={setFocusedFeedId}
                  deleteMode={deleteMode}
                  selectedItemId={selectedItemId}
                  pendingDeleteIds={pendingDeleteIds}
                  handleItemClick={handleItemClick}
                  onItemKeyDown={onItemKeyDown}
                  registerItemButton={registerItemButton}
                  tagColors={tagColors}
                  depth={depth}
                />
              )}
            </div>
          )
        }

        const groupCollapsed = !expandedGroupIds.has(node.group.id)
        const groupFeedIds = new Set<string>()
        function collectFeedIds(n: RssFeedGroupTreeNodeBlock) {
          for (const fc of n.feeds) groupFeedIds.add(fc.id)
          for (const child of n.children) collectFeedIds(child)
        }
        collectFeedIds(node)
        const totalUnread = feedResults
          .filter(f => groupFeedIds.has(f.feedId))
          .reduce((acc, f) => acc + f.items.filter(i => !i.read).length, 0)

        return (
          <div key={node.group.id}>
            <SidebarGroupHeaderBlock
              name={node.group.name}
              expanded={!groupCollapsed}
              onToggle={() => toggleGroupCollapsed(node.group!.id)}
              icon={<FolderOpen className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
              badge={totalUnread > 0 ? totalUnread : undefined}
              depth={depth}
            />
            {/* Group content */}
            {!groupCollapsed && (
              <>
                {node.feeds.map(feedConfig => {
                  const feed = feedResultMap.get(feedConfig.id)
                  if (!feed) return null
                  return (
                    <RssFeedSectionBlock
                      key={feed.feedId}
                      feed={feed}
                      loading={loadingFeedIds.has(feed.feedId)}
                      collapsed={!expandedFeedIds.has(feed.feedId)}
                      toggleCollapsed={toggleFeedCollapsed}
                      setFocusedFeedId={setFocusedFeedId}
                      deleteMode={deleteMode}
                      selectedItemId={selectedItemId}
                      pendingDeleteIds={pendingDeleteIds}
                      handleItemClick={handleItemClick}
                      onItemKeyDown={onItemKeyDown}
                      registerItemButton={registerItemButton}
                      tagColors={tagColors}
                      depth={depth + 1}
                    />
                  )
                })}
                {node.children.length > 0 && (
                  <RssFeedTreeBlock
                    tree={node.children}
                    feedResults={feedResults}
                    loadingFeedIds={loadingFeedIds}
                    expandedFeedIds={expandedFeedIds}
                    expandedGroupIds={expandedGroupIds}
                    toggleFeedCollapsed={toggleFeedCollapsed}
                    toggleGroupCollapsed={toggleGroupCollapsed}
                    setFocusedFeedId={setFocusedFeedId}
                    deleteMode={deleteMode}
                    selectedItemId={selectedItemId}
                    pendingDeleteIds={pendingDeleteIds}
                    handleItemClick={handleItemClick}
                    onItemKeyDown={onItemKeyDown}
                    registerItemButton={registerItemButton}
                    tagColors={tagColors}
                    depth={depth + 1}
                  />
                )}
              </>
            )}
          </div>
        )
      })}
    </>
  )
}

// ---------------------------------------------------------------------------
// Feed section — renders a single feed header + items (used in both flat and grouped modes)
// ---------------------------------------------------------------------------

export function RssFeedSectionBlock({
  feed,
  loading,
  collapsed,
  toggleCollapsed,
  setFocusedFeedId,
  deleteMode,
  selectedItemId,
  pendingDeleteIds,
  handleItemClick,
  onItemKeyDown,
  registerItemButton,
  tagColors,
  depth,
}: {
  feed: RssFeedResultBlock
  loading: boolean
  collapsed: boolean
  toggleCollapsed: (feedId: string) => void
  setFocusedFeedId: (id: string | null) => void
  deleteMode: boolean
  selectedItemId: string | null
  pendingDeleteIds: Set<string>
  handleItemClick: (item: RssFeedItemBlock, rowId: string) => void
  onItemKeyDown: (rowId: string, event: KeyboardEvent<HTMLButtonElement>) => void
  registerItemButton: (rowId: string, node: HTMLButtonElement | null) => void
  tagColors: Record<string, string>
  depth: number
}) {
  const unread = feed.items.filter(i => !i.read).length
  return (
    <div>
      <button
        type="button"
        onClick={() => !deleteMode && toggleCollapsed(feed.feedId)}
        onDoubleClick={() => !deleteMode && setFocusedFeedId(feed.feedId)}
        className="flex w-full items-center gap-1.5 border-b border-border/30 px-3 py-3 text-left text-label leading-4 hover:bg-muted/50"
        style={depth > 0 ? { paddingLeft: `${12 + depth * 12}px` } : undefined}
      >
        {collapsed
          ? <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          : <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
        <Rss className="h-3.5 w-3.5 shrink-0 text-tone-orange-vivid" />
        <span className="min-w-0 flex-1 truncate font-medium">{feed.feedTitle}</span>
        {loading && (
          <SpinnerBlock className="text-muted-foreground" />
        )}
        {unread > 0 && (
          <span className="shrink-0 text-caption tabular-nums text-muted-foreground">
            {unread}
          </span>
        )}
      </button>
      {feed.error && (
        <div className="border-b border-border/30 bg-destructive-vivid/5 px-3 py-1.5 text-micro text-destructive-strong">
          {feed.error}
        </div>
      )}
      {!collapsed && feed.items.map((item, idx) => (
        <RssFeedItemRowBlock
          key={item.id}
          item={item}
          rowId={rssRowIdBlock(feed.feedId, item.id)}
          idx={idx}
          isSelected={selectedItemId === item.id}
          isPendingDelete={pendingDeleteIds.has(item.id)}
          deleteMode={deleteMode}
          handleItemClick={handleItemClick}
          onItemKeyDown={onItemKeyDown}
          registerItemButton={registerItemButton}
          tagColors={tagColors}
        />
      ))}
      {!collapsed && feed.items.length === 0 && !feed.error && (
        <StateLineBlock kind={loading ? 'waiting' : 'empty'} className="justify-center border-b border-border/40">
          {loading ? 'Fetching the stories…' : 'No stories yet.'}
        </StateLineBlock>
      )}
    </div>
  )
}
