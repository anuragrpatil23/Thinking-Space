import { useCallback, useId, useRef, useState } from 'react'
import { Bookmark, Check, Circle } from 'lucide-react'
import { useRssCardReadBlock } from '@/components/lego_blocks/hooks/shared/useRssCardReadBlock'
import RssItemAnnotationMarksBlock from '@/components/lego_blocks/units/RssItemAnnotationMarksBlock'
import RssSourceAvatarBlock from '@/components/lego_blocks/units/RssSourceAvatarBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { SELECTED_ITEM_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'
import { cn } from '@/lib/utils'
import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'

/** One article of the timeline (RssTimelineBlock). */
export default function RssTimelineCardBlock({
  item, feedTitle, alsoInLabel, registerNode, selectionMode, selected, onSelect, onOpen, onViewed,
  onMarkRead, onUnmarkRead, autoViewSuppressed, onToggleSaved,
}: {
  item: RssFeedItemBlock
  feedTitle: string
  alsoInLabel?: string | null
  /** Publishes the card element so the timeline can anchor its scroll to it. */
  registerNode: (itemId: string, node: HTMLElement | null) => void
  selectionMode: boolean
  selected: boolean
  onSelect: () => void
  onOpen: () => void
  onViewed: () => void
  onMarkRead: () => void
  onUnmarkRead: () => void
  /** True once the reader has put this article back to unread — stops the
   *  auto-view observer from immediately undoing that. */
  autoViewSuppressed: boolean
  onToggleSaved: () => void
}) {
  const ref = useRef<HTMLElement | null>(null)
  const setCardRef = useCallback((node: HTMLElement | null) => {
    ref.current = node
    registerNode(item.id, node)
  }, [registerNode, item.id])
  const [expanded, setExpanded] = useState(false)
  const { wasViewed, isMarkedRead, toggleMarkRead } = useRssCardReadBlock({ cardRef: ref, item, autoViewSuppressed, onViewed, onMarkRead, onUnmarkRead })
  // Heard as its title, then what is written under it; every button of the card says of which article.
  const id = useId()
  const title = item.title || '(Untitled)'
  const hasMore = item.title.length > 150 || item.description.length > 280

  return (
    <article
      ref={setCardRef} aria-labelledby={`${id}title`}
      className={cn(
        'relative flex gap-3 border-b border-border/60 px-4 py-3.5',
        // Opacity has to be named explicitly — `transition-colors` does not
        // cover it, which is what made the dim land as a hard 45% snap.
        'transition-[opacity,background-color] duration-500 ease-out',
        selected && SELECTED_ITEM_CLASS_BLOCK,
        // Dismissed articles recede, gently. Deep enough to read as handled,
        // shallow enough that it doesn't yank the eye down the page.
        !selected && isMarkedRead && 'opacity-70',
      )}
    >
      <div className="shrink-0 pt-0.5">
        {selectionMode ? (
          <button
            type="button"
            onClick={onSelect}
            role="checkbox"
            aria-checked={selected}
            aria-label={`Select: ${title}`}
            className={cn(
              'ltm-touch-target grid h-8 w-8 place-items-center rounded-full border transition-colors',
              selected ? 'border-control-on bg-control-on text-white' : 'border-border text-transparent',
            )}
          >
            <Check className="h-3.5 w-3.5" />
          </button>
        ) : <RssSourceAvatarBlock link={item.link} feedTitle={feedTitle} />}
      </div>

      <div className="min-w-0 flex-1">
        <button type="button" aria-pressed={selectionMode ? selected : undefined} aria-labelledby={`${id}title`} aria-describedby={`${id}from ${id}text`} onClick={selectionMode ? onSelect : onOpen} className="block w-full text-left">
          <CardSourceLineBlock id={`${id}from`} item={item} feedTitle={feedTitle} alsoInLabel={alsoInLabel} wasViewed={wasViewed} />

          <div className="mt-1 flex gap-3">
            <div className="min-w-0 flex-1">
              <h3 id={`${id}title`} className={cn(
                'text-lead font-semibold leading-[1.35] tracking-[-0.01em]',
                !expanded && 'line-clamp-3',
              )}>
                {title}
              </h3>
              <RssItemAnnotationMarksBlock itemId={item.id} className="mt-1" />
              {/* Collapsed, the teaser sits beside the thumbnail. Expanded, it
                  moves below (see the full-width copy) so the long text uses the
                  whole card instead of wrapping in the narrow column the image
                  leaves behind. */}
              {item.description && !expanded && (
                // No `whitespace-pre-wrap`: WebKit silently refuses to apply
                // -webkit-line-clamp when white-space is pre-wrap, which let feed
                // descriptions run to full length and made cards enormous.
                // Normal whitespace handling also collapses the ragged newlines
                // that come out of stripped feed HTML.
                <p id={`${id}text`} className="mt-1 line-clamp-2 text-reading leading-[1.45] text-muted-foreground">
                  {item.description}
                </p>
              )}
            </div>
            {item.imageUrl && <ArticleThumbnail url={item.imageUrl} />}
          </div>

          {item.description && expanded && (
            <p id={`${id}text`} className="mt-2 text-reading leading-[1.5] text-muted-foreground">
              {item.description}
            </p>
          )}
        </button>

        {hasMore && (
          <Button
            type="button"
            onClick={() => setExpanded(current => !current)}
            variant="link" aria-expanded={expanded} aria-label={`${expanded ? 'Show less' : 'Show more'}: ${title}`}
            className="mt-1 text-reading"
          >
            {expanded ? 'Show less' : 'Show more'}
          </Button>
        )}

        {!selectionMode && <CardActionsBlock title={title} isMarkedRead={isMarkedRead} keep={Boolean(item.keep)} onToggleRead={toggleMarkRead} onToggleSaved={onToggleSaved} />}
      </div>
    </article>
  )
}

/** The source, when, where else it stands, and the dot of one not seen yet. */
function CardSourceLineBlock({ id, item, feedTitle, alsoInLabel, wasViewed }: { id: string; item: RssFeedItemBlock; feedTitle: string; alsoInLabel?: string | null; wasViewed: boolean }) {
  const date = item.pubDate ? new Date(item.pubDate) : null
  const dateLabel = date && !Number.isNaN(date.getTime())
    ? date.toLocaleString(appLocaleBlock(), {
      month: 'short', day: 'numeric',
      ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
      hour: 'numeric', minute: '2-digit',
    })
    : ''
  return (
    <div id={id} className="flex items-center gap-1.5 largest-text:flex-wrap text-body leading-5">
      <span className="min-w-0 truncate font-semibold">{feedTitle}</span>
      {dateLabel && (
        <>
          <span aria-hidden className="text-muted-foreground">·</span>
          <time className="shrink-0 text-muted-foreground">{dateLabel}</time>
        </>
      )}
      {alsoInLabel && (
        <>
          <span aria-hidden className="text-muted-foreground">·</span>
          <span className="min-w-0 truncate text-muted-foreground">{alsoInLabel}</span>
        </>
      )}
      {/* Fixed-size slot: the old dot/eye swap changed the element and its
          size (h-2 -> h-4), so the meta row reflowed the instant an
          article was viewed. Now only opacity changes. */}
      <span className="ml-auto grid h-2 w-2 shrink-0 place-items-center">
        <span
          {...(wasViewed ? {} : { role: 'img', 'aria-label': 'Unread' })}
          className={cn(
            'h-2 w-2 rounded-full bg-primary transition-opacity duration-500 ease-out',
            wasViewed && 'opacity-0',
          )}
        />
      </span>
    </div>
  )
}

function CardActionsBlock({ title, isMarkedRead, keep, onToggleRead, onToggleSaved }: { title: string; isMarkedRead: boolean; keep: boolean; onToggleRead: () => void; onToggleSaved: () => void }) {
  return (
    <div className="mt-2 flex items-center gap-1 text-muted-foreground">
      <Button
        type="button"
        onClick={onToggleRead}
        on={isMarkedRead} aria-label={`${isMarkedRead ? 'Read' : 'Mark read'}: ${title}`}
        title={isMarkedRead ? 'Marked read — tap to put back to unread' : 'Mark read'}
        variant="outline" size="sm"
      >
        {isMarkedRead
          ? <Check className="h-4 w-4 scale-110 transition-transform duration-200" />
          : <Circle />}
        {isMarkedRead ? 'Read' : 'Mark read'}
      </Button>
      <Button
        type="button"
        onClick={onToggleSaved}
        title={keep ? 'Remove from saved' : 'Save article'}
        square on={keep} aria-label={`${keep ? 'Remove from saved' : 'Save article'}: ${title}`}
        className="ml-auto"
      ><Bookmark className={cn(keep && 'fill-current')} /></Button>
    </div>
  )
}

/** Lead image. Collapses entirely if the URL 404s or the host blocks hotlinking,
 *  so a broken feed never leaves a torn box in the list. */
function ArticleThumbnail({ url }: { url: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) return null
  return (
    <img
      src={url}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className="h-[76px] w-[76px] shrink-0 rounded-xl border border-border/60 object-cover"
    />
  )
}
