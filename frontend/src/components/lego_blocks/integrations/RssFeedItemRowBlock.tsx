// One article as a row of a feed list: the RSS panel and F9's day list share it.

import { memo, type KeyboardEvent } from 'react'
import { Bookmark, Check, Circle, Star } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import RssItemAnnotationMarksBlock from '@/components/lego_blocks/units/RssItemAnnotationMarksBlock'
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { tagColorClassBlock, tagColorStyleBlock, tagLookupKeyBlock } from '@/services/lego_blocks/units/tagBlock'
import { rssAgeTextBlock, rssTimeTextBlock } from '@/services/lego_blocks/units/rssDateTextBlock'
import { cn } from '@/lib/utils'

// Memoised: moving the selection re-renders only the two rows whose
// `isSelected` changed, not every row of every day in the list.
const RssFeedItemRowBlock = memo(FeedItemRowImpl)
export default RssFeedItemRowBlock

function FeedItemRowImpl({
  item: rawItem,
  readOverride,
  rowId,
  idx,
  sourceLabel,
  alsoInLabel,
  alsoInTitle,
  isSelected,
  isPendingDelete,
  deleteMode,
  handleItemClick,
  onItemKeyDown,
  registerItemButton,
  tagColors,
}: {
  item: RssFeedItemBlock
  /** The whole story is read (another copy was): show this row as read */
  readOverride?: boolean
  rowId: string
  idx: number
  /** Source feed name, shown only in the merged unread inbox. */
  sourceLabel?: string
  /** "also in …" — the other feeds this article is in. Merged inbox only. */
  alsoInLabel?: string | null
  alsoInTitle?: string
  isSelected: boolean
  isPendingDelete: boolean
  deleteMode: boolean
  handleItemClick: (item: RssFeedItemBlock, rowId: string) => void
  onItemKeyDown: (rowId: string, event: KeyboardEvent<HTMLButtonElement>) => void
  registerItemButton: (rowId: string, node: HTMLButtonElement | null) => void
  tagColors: Record<string, string>
}) {
  const item = readOverride && !rawItem.read ? { ...rawItem, read: true } : rawItem
  const hasMeta = item.keep || item.important || (item.tags?.length ?? 0) > 0
  return (
    <button
      type="button"
      ref={node => { registerItemButton(rowId, node) }}
      onClick={() => handleItemClick(item, rowId)}
      onKeyDown={event => onItemKeyDown(rowId, event)}
      className={cn(
        // No focus ring: the selection colour already marks the row, and keyboard reading is the main way through
        // No colour transition: the selection must land the moment a key is pressed
        'flex w-full items-start gap-2 border-b border-border/40 px-3 py-3 text-left text-xs outline-none focus-visible:outline-none focus-visible:ring-0',
        deleteMode && isPendingDelete && 'border-destructive-vivid/30 bg-destructive-vivid/10 hover:bg-destructive-vivid/15',
        deleteMode && !isPendingDelete && 'opacity-40',
        !deleteMode && isSelected && 'border-[var(--ltm-explorer-selected-color,#c73773)] bg-[var(--ltm-explorer-selected-color,#c73773)] text-white hover:bg-[var(--ltm-explorer-selected-color,#c73773)]',
        !deleteMode && !isSelected && 'hover:bg-muted/40',
        !deleteMode && !isSelected && item.read && 'opacity-55',
      )}
    >
      <span className="flex shrink-0 flex-col items-center gap-0.5 pt-0.5">
        {deleteMode ? (
          <APP_ICONS.delete className={cn(
            'h-3.5 w-3.5 transition-colors duration-200',
            isPendingDelete ? 'text-destructive animate-pulse' : 'text-muted-foreground/30',
          )} />
        ) : (
          <>
            <span className={cn(
              'text-nano font-medium leading-none tabular-nums',
              isSelected ? 'text-white/70' : 'text-muted-foreground/50',
            )}>
              {idx + 1}
            </span>
            {item.read
              ? <Check className={cn('h-3 w-3', isSelected ? 'text-white/70' : 'text-muted-foreground/50')} />
              : <Circle className={cn('h-3 w-3', isSelected ? 'fill-white text-white' : 'fill-primary/70 text-primary/70')} />}
          </>
        )}
      </span>
      <div className="min-w-0 flex-1">
        <div className={cn(
          'line-clamp-2 leading-snug',
          deleteMode && isPendingDelete && 'line-through text-destructive/70',
          !deleteMode && (!item.read && !isSelected) && 'font-medium',
          !deleteMode && isSelected && 'font-medium',
        )}>
          {item.title || '(Untitled)'}
        </div>
        {/* The AI's summary when it has read the article; otherwise the feed's own teaser */}
        {item.aiSummary && !isPendingDelete ? (
          <div className={cn(
            'mt-0.5 line-clamp-3 text-caption leading-snug',
            isSelected ? 'text-white/85' : 'text-muted-foreground',
          )}>
            <span className={cn('mr-1 rounded px-1 py-px text-nano font-semibold', isSelected ? 'bg-white/20 text-white' : 'bg-tone-violet-vivid/15 text-tone-violet')} title={`Summary by ${item.aiSummary.model || 'AI'}`}>AI</span>
            {item.aiSummary.text.replace(/\n/g, ' ')}
          </div>
        ) : item.description && !isPendingDelete && (
          <div className={cn(
            'mt-0.5 line-clamp-2 text-caption leading-snug',
            isSelected ? 'text-white/75' : 'text-muted-foreground',
          )}>
            {item.description}
          </div>
        )}
        {(item.pubDate || sourceLabel) && !isPendingDelete && (
          <div className={cn(
            'mt-0.5 flex items-center gap-1 text-micro leading-tight',
            isSelected ? 'text-white/60' : 'text-muted-foreground/70',
          )}>
            {/* The merged inbox mixes feeds, so each row has to name its source. */}
            {sourceLabel && (
              <span className={cn(
                'min-w-0 max-w-[45%] truncate font-medium',
                isSelected ? 'text-white/75' : 'text-muted-foreground',
              )}>
                {sourceLabel}
              </span>
            )}
            {sourceLabel && item.pubDate && <span aria-hidden>·</span>}
            {item.pubDate && (
              <span className="shrink-0 tabular-nums">{rssTimeTextBlock(item.pubDate)}</span>
            )}
            {alsoInLabel && (
              <>
                <span aria-hidden>·</span>
                <span className="min-w-0 truncate" title={alsoInTitle}>{alsoInLabel}</span>
              </>
            )}
            <RssItemAnnotationMarksBlock itemId={item.id} inverted={isSelected} className="ml-auto" />
          </div>
        )}
        {hasMeta && !isPendingDelete && (
          <div className="mt-1 flex flex-wrap items-center gap-1">
            {item.keep && (
              <Bookmark className={cn(
                'h-3 w-3 shrink-0',
                isSelected ? 'fill-white/80 text-white/80' : 'fill-warning-vivid text-warning-vivid',
              )} />
            )}
            {item.important && (
              <Star className={cn(
                'h-3 w-3 shrink-0',
                isSelected ? 'fill-white/80 text-white/80' : 'fill-tone-rose-vivid text-destructive',
              )} />
            )}
            {item.tags?.map(tag => (
              <span
                key={tag}
                className={cn(
                  'inline-flex items-center rounded-full border px-1.5 py-px text-micro font-medium',
                  isSelected ? 'border-white/20 bg-white/20 text-white' : tagColorClassBlock(tag, 'solid'),
                )}
                style={isSelected ? undefined : tagColorStyleBlock(tag, 'solid', tagColors[tagLookupKeyBlock(tag)])}
              >
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>
      <span className={cn(
        'shrink-0 whitespace-nowrap text-micro',
        deleteMode && isPendingDelete ? 'text-destructive/50' : '',
        !deleteMode && isSelected ? 'text-white/70' : 'text-muted-foreground',
      )}>
        {rssAgeTextBlock(item.pubDate)}
      </span>
    </button>
  )
}
