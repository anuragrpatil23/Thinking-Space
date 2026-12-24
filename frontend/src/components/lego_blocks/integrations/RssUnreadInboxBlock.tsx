import type { ComponentProps } from 'react'
import { ChevronDown, ChevronRight, Sparkles } from 'lucide-react'
import RssFeedItemRowBlock from './RssFeedItemRowBlock'
import { rssAlsoInLabelBlock, type RssUnreadInboxEntryBlock } from '@/services/lego_blocks/units/rssDuplicateBlock'
import { RSS_UNREAD_INBOX_ID_BLOCK, rssRowIdBlock } from '@/services/lego_blocks/units/rssRowsBlock'

type RowProps = ComponentProps<typeof RssFeedItemRowBlock>

/** The Explorer's "All Unread": one flat queue across every source, so new articles can be read straight through. */
export default function RssUnreadInboxBlock({ entries, expanded, onToggle, selectedItemId, handleItemClick, onItemKeyDown, registerItemButton, tagColors }: {
  entries: RssUnreadInboxEntryBlock[]
  expanded: boolean
  onToggle: () => void
  selectedItemId: string | null
} & Pick<RowProps, 'handleItemClick' | 'onItemKeyDown' | 'registerItemButton' | 'tagColors'>) {
  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center gap-1.5 border-b border-border/30 bg-primary/5 px-3 py-3 text-left text-label leading-4 hover:bg-primary/10"
      >
        {expanded
          ? <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          : <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
        <Sparkles className="h-3.5 w-3.5 shrink-0 text-primary" />
        <span className="min-w-0 flex-1 truncate font-medium">All Unread</span>
        <span className="shrink-0 text-caption tabular-nums text-muted-foreground">
          {entries.filter(entry => !entry.item.read).length}
        </span>
      </button>
      {expanded && entries.map((entry, idx) => (
        <RssFeedItemRowBlock
          key={entry.item.id}
          item={entry.item}
          rowId={rssRowIdBlock(RSS_UNREAD_INBOX_ID_BLOCK, entry.item.id)}
          idx={idx}
          sourceLabel={entry.feedTitle}
          alsoInLabel={rssAlsoInLabelBlock(entry.alsoIn)}
          alsoInTitle={entry.alsoIn?.join(', ')}
          isSelected={selectedItemId === entry.item.id}
          isPendingDelete={false}
          deleteMode={false}
          handleItemClick={handleItemClick}
          onItemKeyDown={onItemKeyDown}
          registerItemButton={registerItemButton}
          tagColors={tagColors}
        />
      ))}
    </div>
  )
}
