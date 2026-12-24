import { markAllRssItemsReadBlock } from '@/components/lego_blocks/hooks/shared/useRssFeedsBlock'
import type { useRssListChoicesBlock } from '@/components/lego_blocks/hooks/shared/useRssListChoicesBlock'
import type { useRssPanelViewBlock } from '@/components/lego_blocks/hooks/shared/useRssPanelViewBlock'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'

/** The iPhone's one menu of the Feed: everything the desktop's bar holds, named, and what the page adds (`more`). */
export function rssPhoneFilterEntriesBlock({ choices, view, refreshing, onRefresh, onStartRemoval, more = [] }: {
  choices: ReturnType<typeof useRssListChoicesBlock>
  view: ReturnType<typeof useRssPanelViewBlock>
  refreshing: boolean
  onRefresh: () => void
  onStartRemoval: () => void
  more?: ContextMenuEntryBlock[]
}): ContextMenuEntryBlock[] {
  const { readableTab, chooseReadableTab, unreadOnly, toggleUnreadOnly, groupBy, toggleGroupBy } = choices
  const { viewMode, chooseViewMode, reelsAvailable } = view
  return [
    { key: 'readable', label: 'Readable', checked: readableTab === 'readable', onClick: () => chooseReadableTab('readable') },
    { key: 'other', label: 'Other', checked: readableTab === 'other', onClick: () => chooseReadableTab('other') },
    { key: 's1', kind: 'separator' },
    { key: 'unread', label: 'Unread only', checked: unreadOnly, onClick: toggleUnreadOnly },
    ...(viewMode === 'compact' ? [{ key: 'theme', label: 'Group by theme', checked: groupBy === 'themes', onClick: toggleGroupBy }] : []),
    { key: 's2', kind: 'separator' },
    { key: 'list', label: 'List', checked: viewMode === 'compact', onClick: () => chooseViewMode('compact') },
    { key: 'cards', label: 'Cards', checked: viewMode === 'timeline', onClick: () => chooseViewMode('timeline') },
    ...(reelsAvailable ? [{ key: 'reels', label: 'Reels', checked: viewMode === 'reels', onClick: () => chooseViewMode('reels') }] : []),
    { key: 's3', kind: 'separator' },
    // The list refreshes by a pull; the cards and reels have no top to pull
    ...(viewMode !== 'compact' ? [{ key: 'refresh', label: refreshing ? 'Refreshing…' : 'Refresh', disabled: refreshing, onClick: onRefresh }] : []),
    { key: 'all-read', label: 'Mark all read', onClick: () => markAllRssItemsReadBlock() },
    { key: 'remove', label: 'Remove read articles', destructive: true, onClick: onStartRemoval },
    ...(more.length ? [{ key: 's4', kind: 'separator' as const }, ...more] : []),
  ]
}
