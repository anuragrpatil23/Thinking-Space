// The feed panel's bar: its name, what the list shows, and what can be done to it.

import type { ReactNode } from 'react'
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
        <button
          type="button"
          onClick={onClearFocus}
          className="ltm-touch-target inline-flex shrink-0 items-center justify-center rounded-md p-2 text-muted-foreground hover:bg-muted/80 hover:text-foreground"
          title="Show all feeds"
        >
          <APP_ICONS.back className="h-4 w-4" />
        </button>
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
        <button
          type="button"
          onClick={onToggleExpandAll}
          title={anythingExpanded ? 'Collapse all' : 'Expand all'}
          className="ltm-touch-target inline-flex shrink-0 items-center justify-center rounded-md p-2"
        >
          {anythingExpanded ? <ChevronsDownUp className="h-4 w-4" /> : <ChevronsUpDown className="h-4 w-4" />}
        </button>
      )}

      {!deleteMode && (
        <button
          type="button"
          onClick={onToggleViewMode}
          className={cn(
            'ltm-touch-target inline-flex shrink-0 items-center justify-center rounded-md p-2 hover:bg-muted/80 hover:text-foreground',
            viewMode === 'reels' ? 'text-primary' : 'text-muted-foreground',
          )}
          title={
            viewMode === 'compact' ? 'Use timeline view'
              : viewMode === 'timeline' ? 'Use reels view'
                : 'Use compact feed view'
          }
        >
          {viewMode === 'reels' ? <Layers className="h-4 w-4" /> : <List className="h-4 w-4" />}
        </button>
      )}

      {!deleteMode && !native && typeof totalUnread === 'number' && totalUnread > 0 && (
        <span className="shrink-0 text-micro text-muted-foreground">{totalUnread} unread</span>
      )}
      {!deleteMode && onMarkAllRead && (
        <button
          type="button"
          onClick={onMarkAllRead}
          className="ltm-touch-target inline-flex shrink-0 items-center justify-center rounded-md p-2 text-muted-foreground hover:bg-muted/80 hover:text-foreground"
          title="Mark all read"
        >
          <Check className="h-4 w-4" />
        </button>
      )}

      {/* Delete mode: cancel + confirm */}
      {deleteMode ? (
        <>
          <button
            type="button"
            onClick={onCancelDeleteMode}
            className="ltm-touch-target inline-flex shrink-0 items-center justify-center rounded-md p-2 text-muted-foreground hover:bg-muted/80 hover:text-foreground"
            title="Cancel"
          >
            <X className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onConfirmDelete}
            disabled={pendingDeleteCount === 0}
            className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1.5 text-caption font-medium text-destructive-strong hover:bg-destructive-vivid/10 disabled:opacity-40"
            title="Confirm deletion"
          >
            <APP_ICONS.delete className="h-3.5 w-3.5" />
            {pendingDeleteCount > 0 && pendingDeleteCount}
          </button>
        </>
      ) : onEnterDeleteMode ? (
        <button
          type="button"
          onClick={onEnterDeleteMode}
          className="ltm-touch-target inline-flex shrink-0 items-center justify-center rounded-md p-2 text-muted-foreground hover:bg-destructive-vivid/10 hover:text-destructive-strong"
          title="Remove read articles"
        >
          <APP_ICONS.delete className="h-4 w-4" />
        </button>
      ) : null}

      {!deleteMode && (
        <>
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="ltm-touch-target inline-flex shrink-0 items-center justify-center rounded-md p-2 text-muted-foreground hover:bg-muted/80 hover:text-foreground disabled:opacity-40"
            title="Refresh feeds"
          >
            <APP_ICONS.refresh className={cn('h-4 w-4', refreshing && 'animate-spin')} />
          </button>
          {/* In F9 the feed is a page, not a panel: nothing to close */}
          {!native && (
            <button
              type="button"
              onClick={onClose}
              className="ltm-touch-target inline-flex shrink-0 items-center justify-center rounded-md p-2 text-muted-foreground hover:bg-muted/80 hover:text-foreground"
              title="Close the feed"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </>
      )}
    </div>
  )
}
