// One article as a row of a feed list: the RSS panel and F9's day list share it.

import { memo, type KeyboardEvent } from 'react'
import { Bookmark, Check, Circle, Star, Trash2 } from 'lucide-react'
import RssItemAnnotationMarksBlock from '@/components/lego_blocks/units/RssItemAnnotationMarksBlock'
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { tagColorClassBlock, tagColorStyleBlock, tagLookupKeyBlock } from '@/services/lego_blocks/units/tagBlock'
import { cn } from '@/lib/utils'

function formatRelativeDate(dateStr: string | null): string {
  if (!dateStr) return ''
  try {
    const date = new Date(dateStr)
    if (isNaN(date.getTime())) return ''
    const now = Date.now()
    const diffMs = now - date.getTime()
    const diffMin = Math.floor(diffMs / 60000)
    if (diffMin < 1) return 'just now'
    if (diffMin < 60) return `${diffMin}m`
    const diffHrs = Math.floor(diffMin / 60)
    if (diffHrs < 24) return `${diffHrs}h`
    const diffDays = Math.floor(diffHrs / 24)
    if (diffDays < 30) return `${diffDays}d`
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  } catch {
    return ''
  }
}

/** Absolute publish date + time for the row body, e.g. "Mar 5, 2:30 PM" (year
 *  added only when it isn't the current year). The corner still shows the terse
 *  relative age; this line is the exact timestamp the user asked to see. */
function formatAbsoluteDateTime(dateStr: string | null): string {
  if (!dateStr) return ''
  try {
    const date = new Date(dateStr)
    if (isNaN(date.getTime())) return ''
    const includeYear = date.getFullYear() !== new Date().getFullYear()
    return date.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      ...(includeYear ? { year: 'numeric' } : {}),
      hour: 'numeric',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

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
          <Trash2 className={cn(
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
            <span className={cn('mr-1 rounded px-1 py-px text-nano font-semibold uppercase tracking-wide', isSelected ? 'bg-white/20 text-white' : 'bg-tone-violet-vivid/15 text-tone-violet')} title={`Summary by ${item.aiSummary.model || 'AI'}`}>AI</span>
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
            'mt-1 flex items-center gap-1 text-micro leading-none',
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
              <span className="shrink-0 tabular-nums">{formatAbsoluteDateTime(item.pubDate)}</span>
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
        {formatRelativeDate(item.pubDate)}
      </span>
    </button>
  )
}
