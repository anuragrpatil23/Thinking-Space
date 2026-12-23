// The feed panel's bar: its name, what the list shows, and what can be done to it.

import type { ReactNode } from 'react'
import { SpinnerBlock } from '@/components/lego_blocks/units/ui/SpinnerBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { Check, ChevronsDownUp, ChevronsUpDown, Layers, List, Rss, X } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import type { RssViewModeBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { cn } from '@/lib/utils'

export default function RssFeedPanelHeaderBlock({
  native = false,
  title,
  onClose,
  onRefresh,
  refreshing,
  totalUnread,
  onMarkAllRead,
  deleteMode,
  pendingDeleteCount,
  onEnterDeleteMode,
  onConfirmDelete,
  onCancelDeleteMode,
  focusedFeedId,
  onClearFocus,
  viewMode,
  onToggleViewMode,
  readableTab,
  onChooseReadableTab,
  unreadOnly,
  onToggleUnreadOnly,
  anythingExpanded,
  onToggleExpandAll,
  sourceFilter,
}: {
  /** F9's look on a phone */
  native?: boolean
  title: string
  onClose: () => void
  onRefresh: () => void
  refreshing: boolean
  totalUnread?: number
  onMarkAllRead?: () => void
  deleteMode: boolean
  pendingDeleteCount: number
  /** Omitted by modes with no row-selection surface. Reels is one: entering
   *  delete mode there selects articles invisibly, so a second tap would bulk
   *  delete with nothing on screen to review or deselect. */
  onEnterDeleteMode?: () => void
  onConfirmDelete: () => void
  onCancelDeleteMode: () => void
  focusedFeedId?: string | null
  onClearFocus?: () => void
  viewMode: RssViewModeBlock
  onToggleViewMode: () => void
  /** Native only: Readable (in full) or Other (the rest). */
  readableTab?: 'readable' | 'other'
  onChooseReadableTab?: (tab: 'readable' | 'other') => void
  /** Native only: only unread articles, folders kept. */
  unreadOnly?: boolean
  onToggleUnreadOnly?: () => void
  anythingExpanded?: boolean
  onToggleExpandAll?: () => void
  /** Native day inbox: the sources pill, beside Unread */
  sourceFilter?: ReactNode
}) {
  return (
    <div className={cn(
      'flex shrink-0 items-center gap-1 border-b px-2 py-1.5 transition-colors duration-200',
      deleteMode ? 'border-destructive-vivid/30 bg-destructive-vivid/5' : native ? 'border-border/60' : 'border-border/50',
      native && '[&_button]:text-muted-foreground/70 [&_button:hover]:text-foreground',
      // On a phone the native bar holds more than one row's width: it wraps
      // rather than pushing refresh, remove and mark-all-read off the edge.
      native && 'flex-wrap gap-y-1',
    )}>
      {focusedFeedId && onClearFocus && !deleteMode && (
        <IconButtonBlock icon={APP_ICONS.back} label="Show all feeds" onClick={onClearFocus} />
      )}
      {!native && <Rss className="h-3.5 w-3.5 shrink-0 text-tone-orange-vivid" />}
      {/* Native: the page already says Feed, so the bar leads with the Readable / Other tabs;
          a single source still shows its name */}
      {!deleteMode && onChooseReadableTab && (
        <WorkspaceSegmentedBlock
          ariaLabel="Readable or other"
          // This bar greys every button in it; the chosen one keeps its full-strength word.
          className="ml-1 [&_button[aria-pressed=true]]:!text-foreground"
          options={[
            { value: 'readable', label: 'Readable', title: 'Articles the app can show in full' },
            { value: 'other', label: 'Other', title: 'Teasers behind a paywall, and links that do not load' },
          ]}
          value={readableTab ?? 'readable'}
          onChange={onChooseReadableTab}
        />
      )}
      {(!native || focusedFeedId) && (
        <span className={cn('min-w-0 truncate', native ? 'pl-1.5 text-body font-semibold' : 'flex-1 text-xs font-medium')}>{title}</span>
      )}
      {native && <span className="flex-1" />}
      {!deleteMode && onToggleUnreadOnly && (
        <button
          type="button"
          onClick={onToggleUnreadOnly}
          aria-pressed={Boolean(unreadOnly)}
          title={unreadOnly ? 'Showing unread only (click for everything)' : 'Show unread only'}
          className={cn('shrink-0 rounded-md px-2 py-1 text-caption font-medium', unreadOnly && '!bg-border/80 !text-foreground dark:!text-white')}
        >
          Unread
        </button>
      )}
      {!deleteMode && sourceFilter}
      {!deleteMode && onToggleExpandAll && (
        <IconButtonBlock icon={anythingExpanded ? ChevronsDownUp : ChevronsUpDown} label={anythingExpanded ? 'Collapse all' : 'Expand all'} onClick={onToggleExpandAll} />
      )}

      {!deleteMode && (
        <IconButtonBlock icon={viewMode === 'reels' ? Layers : List} label={viewMode === 'compact' ? 'Use timeline view' : viewMode === 'timeline' ? 'Use reels view' : 'Use compact feed view'} onClick={onToggleViewMode} />
      )}

      {!deleteMode && !native && typeof totalUnread === 'number' && totalUnread > 0 && (
        <span className="shrink-0 text-micro text-muted-foreground">{totalUnread} unread</span>
      )}
      {!deleteMode && onMarkAllRead && (
        <IconButtonBlock icon={Check} label="Mark all read" onClick={onMarkAllRead} />
      )}

      {/* Delete mode: cancel + confirm */}
      {deleteMode ? (
        <>
          <IconButtonBlock icon={X} label="Cancel" onClick={onCancelDeleteMode} />
          <Button
            type="button"
            onClick={onConfirmDelete}
            disabled={pendingDeleteCount === 0}
            title="Confirm deletion"
            variant="outline" size="sm" destructive aria-label={`Remove ${pendingDeleteCount}`}
          >
            <APP_ICONS.delete />
            {pendingDeleteCount > 0 && pendingDeleteCount}
          </Button>
        </>
      ) : onEnterDeleteMode ? (
        <IconButtonBlock icon={APP_ICONS.delete} label="Remove read articles" destructive onClick={onEnterDeleteMode} />
      ) : null}

      {!deleteMode && (
        <>
          <Button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            title="Refresh feeds"
            square aria-label="Refresh feeds"
          ><SpinnerBlock icon={APP_ICONS.refresh} turning={refreshing} className="h-4 w-4" /></Button>
          {/* In F9 the feed is a page, not a panel: nothing to close */}
          {!native && (
            <IconButtonBlock icon={X} label="Close the feed" onClick={onClose} />
          )}
        </>
      )}
    </div>
  )
}
