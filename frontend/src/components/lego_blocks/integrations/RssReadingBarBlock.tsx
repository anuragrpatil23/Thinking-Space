// F9's Feed on the desktop: the two-row bar over the story list. Two rows, so
// nothing is cut off at the narrowest width the list can have. While read
// articles are being removed the same two rows hold that job, so the list
// under them does not move.

import { useRef, type ReactNode } from 'react'
import { useFocusHandedOverBlock } from '@/components/lego_blocks/hooks/shared/useFocusHandedOverBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { Check, ChevronsDownUp, ChevronsUpDown, Layers, List } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import type { RssViewModeBlock } from '@/services/lego_blocks/units/rssRowsBlock'
import { cn } from '@/lib/utils'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'
import { SpinnerBlock } from '@/components/lego_blocks/units/ui/SpinnerBlock'

export interface RssReadingRemovalBlock {
  /** Articles picked to be removed */
  picked: number
  /** Whether the list has any read article that may go */
  any: boolean
  onConfirm: () => void
  onCancel: () => void
}

export default function RssReadingBarBlock({
  readableTab, onChooseReadableTab, unreadOnly, onToggleUnreadOnly, byTheme, onToggleByTheme, sourcePicker,
  anythingOpen, onToggleAll, viewMode, onToggleViewMode, onMarkAllRead, onStartRemoval, refreshing, onRefresh, removal,
}: {
  readableTab: 'readable' | 'other'
  onChooseReadableTab: (tab: 'readable' | 'other') => void
  unreadOnly: boolean
  onToggleUnreadOnly: () => void
  /** Null where the view has no groups (the timeline) */
  byTheme: boolean | null
  onToggleByTheme: () => void
  sourcePicker: ReactNode
  anythingOpen: boolean
  /** Left out where there is nothing to fold */
  onToggleAll?: () => void
  viewMode: RssViewModeBlock
  onToggleViewMode: () => void
  onMarkAllRead: () => void
  onStartRemoval: () => void
  refreshing: boolean
  onRefresh: () => void
  /** Set while read articles are being removed */
  removal: RssReadingRemovalBlock | null
}) {
  const bar = useRef<HTMLDivElement>(null)
  useFocusHandedOverBlock(removal !== null, isRemoving => bar.current?.querySelector<HTMLElement>(isRemoving ? 'button' : 'button[aria-label="Remove read articles"]'))
  const row = 'flex min-h-[30px] items-center largest-text:flex-wrap'
  const icon = 'h-[30px] min-h-0 w-[30px] min-w-0 shrink-0'
  if (removal) {
    const { picked, any } = removal
    return (
      <div ref={bar} className="shrink-0 space-y-2 border-b border-border bg-destructive-vivid/5 px-3 pb-2 pt-2.5">
        <div className={cn(row, 'gap-1.5')}>
          <span className="min-w-0 flex-1 truncate text-body font-semibold">Remove read articles</span>
          <Button type="button" onClick={removal.onCancel} variant="outline" size="sm">Cancel</Button>
          <Button
            type="button"
            onClick={removal.onConfirm}
            disabled={picked === 0}
            size="sm" destructive
          >
            <APP_ICONS.delete aria-hidden />
            <span className="tabular-nums">Remove {picked > 0 && picked}</span>
          </Button>
        </div>
        <p aria-live="polite" className="flex min-h-7 items-center text-label leading-tight text-foreground/80">
          {picked > 0 ? `${picked} picked from this list. Click a story to keep it.`
            : any ? 'Nothing picked. Click a story to pick it.'
              : 'No read story here to remove. Kept, important and tagged ones stay.'}
        </p>
      </div>
    )
  }
  return (
    <div ref={bar} className="shrink-0 space-y-2 border-b border-border px-3 pb-2 pt-2.5">
      <div className={row}>
        <WorkspaceSegmentedBlock
          ariaLabel="Readable or other"
          options={[
            { value: 'readable', label: 'Readable', title: 'Articles the app can show in full' },
            { value: 'other', label: 'Other', title: 'Teasers behind a paywall, and links that do not load' },
          ]}
          value={readableTab}
          onChange={onChooseReadableTab}
        />
        <span className="flex-1" />
        {onToggleAll && <IconButtonBlock className={icon} icon={anythingOpen ? ChevronsDownUp : ChevronsUpDown} label={anythingOpen ? 'Collapse all' : 'Expand all'} onClick={onToggleAll} />}
        <IconButtonBlock
          className={icon}
          icon={viewMode === 'reels' ? Layers : List}
          label={viewMode === 'compact' ? 'Use timeline view' : viewMode === 'timeline' ? 'Use list view' : 'Use compact feed view'}
          onClick={onToggleViewMode}
        />
        <IconButtonBlock className={icon} icon={Check} label="Mark all read" onClick={onMarkAllRead} />
        <IconButtonBlock className={icon} icon={APP_ICONS.delete} label="Remove read articles" onClick={onStartRemoval} />
        <Button square aria-label="Refresh feeds" title="Refresh feeds" className={cn(icon, '-mr-1.5')} disabled={refreshing} onClick={onRefresh}><SpinnerBlock icon={APP_ICONS.refresh} turning={refreshing} className="h-4 w-4" /></Button>
      </div>
      <div className="flex min-h-7 items-center gap-1.5 largest-text:flex-wrap">
        <ChipBlock on={unreadOnly} onClick={onToggleUnreadOnly} title={unreadOnly ? 'Showing unread only (click for everything)' : 'Show unread only'}>Unread</ChipBlock>
        {byTheme !== null && (
          <ChipBlock on={byTheme} onClick={onToggleByTheme} title={byTheme ? 'Grouped by theme, as the AI sorted the news (click to group by source)' : 'Group by theme, as the AI sorted the news'}>By theme</ChipBlock>
        )}
        {sourcePicker}
      </div>
    </div>
  )
}
