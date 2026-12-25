// F9's Feed on the desktop: the column of sources, and the day's stories in
// groups (by source, or by theme). The iPhone draws the same data with
// RssPhoneListBlock.

import { memo, useEffect, useRef, type KeyboardEvent } from 'react'
import { Bookmark, Check, ChevronRight, Circle, Layers, Star } from 'lucide-react'
import { useOneTabStopBlock } from '@/components/lego_blocks/hooks/units/useOneTabStopBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import type { RssThemeDigestEntryBlock } from './RssDayListBlock'
import RssItemAnnotationMarksBlock from '@/components/lego_blocks/units/RssItemAnnotationMarksBlock'
import { FOCUS_RING_CLASS_BLOCK, SELECTED_ROW_CLASS_BLOCK, SELECTED_ITEM_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'
import { rssAgeTextBlock, rssTimeTextBlock } from '@/services/lego_blocks/units/rssDateTextBlock'
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { rssRowIdBlock } from '@/services/lego_blocks/units/rssRowsBlock'
import type { RssColumnSourceBlock } from '@/services/lego_blocks/units/rssSourceColumnBlock'
import { rssCopiesGoingBlock, rssStoriesGoingBlock } from '@/services/lego_blocks/units/rssRemovalBlock'
import { rssDayLabelBlock, rssOutletNameBlock, rssStoryOthersLabelBlock, type RssDayInboxBlock } from '@/services/lego_blocks/units/rssStoryBlock'
import { tagLookupKeyBlock } from '@/services/lego_blocks/units/tagBlock'
import { useHeldDaysBlock, type DaysInViewBlock } from '@/components/lego_blocks/hooks/shared/useDaysInViewBlock'
import { NearEndBlock } from '@/components/lego_blocks/units/ui/NearEndBlock'
import { cn } from '@/lib/utils'
import TagLabelBlock from '@/components/lego_blocks/units/TagLabelBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'

/** Every source by name with its unread count: one click for one source, again
 *  for all. It is the same choice as the Sources menu, which picks several. */
export function RssReadingSourcesBlock({ sources, chosen, onChange }: {
  sources: RssColumnSourceBlock[]
  chosen: string[]
  onChange: (feedIds: string[]) => void
}) {
  const columnRef = useRef<HTMLDivElement>(null)
  const oneStop = useOneTabStopBlock(columnRef)
  const only = chosen.length === 1 ? chosen[0] : null
  useEffect(() => {
    columnRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [only])
  const row = (key: string, name: string, title: string, unread: number, error: string | null, on: boolean, pick: () => void) => (
    <button
      key={key}
      type="button"
      aria-pressed={on}
      title={error ? `${title}: not loading (${error})` : title}
      onClick={pick}
      className={cn(
        'flex min-h-[34px] w-full shrink-0 items-center gap-2 rounded-control px-2.5 text-left text-body [@media(pointer:coarse)]:min-h-11',
        FOCUS_RING_CLASS_BLOCK,
        on ? SELECTED_ROW_CLASS_BLOCK : 'text-foreground hover:bg-border/50',
      )}
    >
      <span className="min-w-0 flex-1 truncate">{name}</span>
      {error && <span role="img" aria-label="Not loading" className="h-1.5 w-1.5 shrink-0 rounded-full bg-destructive-vivid" />}
      {unread > 0 && <span className={cn('shrink-0 text-label font-normal tabular-nums', on ? 'text-foreground/80' : 'text-muted-foreground')}>{unread}</span>}
    </button>
  )
  return (
    <div ref={columnRef} {...oneStop} role="group" aria-label="Sources" className="flex min-h-0 flex-col gap-0.5 overflow-y-auto border-r border-border bg-ground px-2 py-3 [@container(max-width:700px)]:hidden">
      {row('all', 'All', 'All sources', sources.reduce((n, s) => n + s.unread, 0), null, chosen.length === 0, () => onChange([]))}
      {sources.map(s => row(s.feedId, s.name, s.title, s.unread, s.error, chosen.includes(s.feedId), () => onChange(only === s.feedId ? [] : [s.feedId])))}
    </div>
  )
}

/** A day's line over its stories, which folds them; `going` while read articles are being removed. */
function DayHeading({ day, folded, stories, unread, going, onToggle }: { day: string; folded: boolean; stories: number; unread: number; going: number | null; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-expanded={!folded}
      onClick={onToggle}
      className="sticky top-0 z-10 flex h-10 w-full items-center gap-1.5 bg-paper pl-3 pr-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      <ChevronRight className={cn('h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform', !folded && 'rotate-90')} />
      <span className="min-w-0 flex-1 truncate text-title font-bold">{rssDayLabelBlock(day)}</span>
      <span className="shrink-0 text-label tabular-nums text-muted-foreground">
        {going !== null ? <span className="text-destructive">{going} will go, </span> : unread > 0 && `${unread} unread, `}{countBlock(stories, 'story', 'stories')}
      </span>
    </button>
  )
}

const countBlock = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function RssReadingListBlock({
  days, inView, onNearEnd, dayTotals, byTheme, empty, foldedDays, toggleDayFolded, foldedSources, toggleSourceFolded, onSourceFilter,
  selectedItemId, pendingDeleteIds, handleItemClick, onItemKeyDown, registerItemButton, tagColors,
  onOpenDigest, onDigestKeyDown, activeDigestKey, scrollKey, articleOpen,
}: {
  days: RssDayInboxBlock[]
  /** The page's title says the day at the top: each then stands on a ground of its own. */
  inView?: DaysInViewBlock | null
  /** There are older days, drawn when the end is near. */
  onNearEnd?: () => void
  /** The day's whole counts when Unread hides some rows */
  dayTotals: Map<string, { stories: number; unread: number }> | null
  /** Grouped by theme, so each row names its source */
  byTheme: boolean
  /** What to say with no story to show */
  empty: string
  foldedDays: Set<string>
  toggleDayFolded: (day: string) => void
  foldedSources: Set<string>
  toggleSourceFolded: (key: string) => void
  /** Left out when one source is shown already */
  onSourceFilter?: (feedIds: string[]) => void
  selectedItemId: string | null
  /** Set while read articles are being removed: the ones picked */
  pendingDeleteIds: Set<string> | null
  handleItemClick: (item: RssFeedItemBlock, rowId: string) => void
  onItemKeyDown: (rowId: string, event: KeyboardEvent<HTMLButtonElement>) => void
  registerItemButton: (rowId: string, node: HTMLButtonElement | null) => void
  tagColors: Record<string, string>
  onOpenDigest?: (entry: RssThemeDigestEntryBlock) => void
  onDigestKeyDown?: (groupKey: string, event: KeyboardEvent<HTMLButtonElement>) => void
  activeDigestKey: string | null
  /** A change starts the list from its top: another source is another list */
  scrollKey: string
  /** The arrow keys are the open article's: they scroll it and go to the next. Escape gives them back. */
  articleOpen: boolean
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  useHeldDaysBlock(inView, scrollRef)
  const oneStop = useOneTabStopBlock(scrollRef, { paused: articleOpen })
  const shownKeyRef = useRef(scrollKey)
  useEffect(() => {
    if (shownKeyRef.current === scrollKey) return
    shownKeyRef.current = scrollKey
    scrollRef.current?.scrollTo({ top: 0 })
  }, [scrollKey])
  const removing = pendingDeleteIds !== null
  return (
    <div ref={scrollRef} {...oneStop} role="group" aria-label="Stories by day" className="min-h-0 flex-1 overflow-y-auto pb-3">
      {days.length === 0 && <p role="status" className="mx-6 mt-14 text-balance text-center text-reading text-muted-foreground">{empty}</p>}
      {days.map(day => {
        const folded = foldedDays.has(day.day)
        const stories = dayTotals?.get(day.day)?.stories ?? day.storyCount
        const unread = dayTotals?.get(day.day)?.unread ?? day.unreadCount
        let idx = 0
        const goingToday = removing ? day.sources.reduce((n, source) => n + rssStoriesGoingBlock(source.stories, pendingDeleteIds), 0) : 0
        return (
          <section key={day.day} data-day-part={day.day === 'undated' ? undefined : day.day} className={inView ? 'mx-2 mb-2 overflow-clip rounded-xl bg-paper [--paper:var(--muted)]' : undefined}>
            <DayHeading day={day.day} folded={folded} stories={stories} unread={unread} going={removing ? goingToday : null} onToggle={() => toggleDayFolded(day.day)} />
            {!folded && day.sources.map(source => {
              const key = `${day.day}|${source.feedId}`
              const sourceFolded = foldedSources.has(key)
              const going = removing ? rssStoriesGoingBlock(source.stories, pendingDeleteIds) : 0
              const unreadHere = source.stories.filter(story => !story.read).length
              if (sourceFolded) idx += source.stories.length
              return (
                <div key={source.feedId}>
                  {/* Sticky inside its own block: it stays under the day while its stories
                      scroll, until the next group takes its place */}
                  <div className="group sticky top-10 z-[9] flex h-8 items-center gap-2 bg-paper pl-3 pr-4">
                    <button
                      type="button"
                      aria-expanded={!sourceFolded}
                      onClick={() => toggleSourceFolded(key)}
                      className={cn('flex h-6 min-w-0 flex-1 items-center gap-1.5 rounded-md text-left text-label text-muted-foreground hover:text-foreground', FOCUS_RING_CLASS_BLOCK)}
                    >
                      <ChevronRight className={cn('h-3.5 w-3.5 shrink-0 transition-transform', !sourceFolded && 'rotate-90')} />
                      <span className="truncate font-semibold">{source.feedTitle}</span>
                      <span
                        className="shrink-0 tabular-nums"
                        title={unreadHere > 0 ? `${unreadHere} unread of ${countBlock(source.stories.length, 'story', 'stories')}` : undefined}
                      >
                        {source.stories.length === 0 && source.digest
                          ? countBlock(source.digest.sources.length, 'source', 'sources')
                          : unreadHere > 0 ? `${unreadHere} of ${source.stories.length}` : source.stories.length}
                      </span>
                      {going > 0 && <span className="shrink-0 tabular-nums text-destructive">{going} will go</span>}
                    </button>
                    {/* A theme is not a source: "only this" filters by outlet */}
                    {onSourceFilter && !source.feedId.startsWith('theme:') && (
                      <Button
                        variant="link"
                        size="sm"
                        onClick={() => onSourceFilter([source.feedId])}
                        className="opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
                        aria-label={`Only this: ${source.feedTitle}`} title="Show only this source, on every day"
                      >
                        only this
                      </Button>
                    )}
                  </div>
                  {!sourceFolded && source.stories.map(story => {
                    const item = story.lead.item
                    const rowId = rssRowIdBlock(`day:${day.day}`, item.id)
                    const others = rssStoryOthersLabelBlock(story)
                    idx += 1
                    return (
                      <RssReadingRowBlock
                        key={rowId}
                        item={item}
                        read={story.read || item.read}
                        rowId={rowId}
                        place={idx}
                        sourceName={byTheme ? rssOutletNameBlock(story.lead.feedTitle) : null}
                        alsoInLabel={others?.label}
                        alsoInTitle={others?.title}
                        isSelected={!removing && selectedItemId === item.id}
                        copiesGoing={removing ? rssCopiesGoingBlock(story, pendingDeleteIds) : 0}
                        removal={!removing ? null : pendingDeleteIds.has(item.id) ? 'picked' : 'kept'}
                        handleItemClick={handleItemClick}
                        onItemKeyDown={onItemKeyDown}
                        registerItemButton={registerItemButton}
                        tagColors={tagColors}
                      />
                    )
                  })}
                  {/* After the theme's own articles: what the other sources had on it */}
                  {!sourceFolded && source.digest && onOpenDigest && (
                    <DigestRowBlock
                      entry={{ key, theme: source.feedTitle, digest: source.digest }}
                      active={activeDigestKey === key}
                      onOpen={onOpenDigest}
                      onKeyDown={onDigestKeyDown ? event => onDigestKeyDown(key, event) : undefined}
                    />
                  )}
                </div>
              )
            })}
          </section>
        )
      })}
      {onNearEnd && <NearEndBlock onNear={onNearEnd} />}
    </div>
  )
}

// The day and its group stay in sight over the rows: one that is gone to comes to stand under them.
const ROW_CLASS = 'mx-1.5 scroll-mt-[4.5rem] flex w-[calc(100%-0.75rem)] items-start gap-2 rounded-control px-2 pb-2.5 pt-2 text-left'

/** What the other sources had on a theme, read last in it like one more story. */
function DigestRowBlock({ entry, active, onOpen, onKeyDown }: {
  entry: RssThemeDigestEntryBlock
  active: boolean
  onOpen: (entry: RssThemeDigestEntryBlock) => void
  onKeyDown?: (event: KeyboardEvent<HTMLButtonElement>) => void
}) {
  const { digest } = entry
  if (!digest.note && digest.cited.length === 0) return null
  const lead = digest.note?.replace(/^- /gm, '') ?? `Also covered: ${digest.cited.map(c => `${c.topic} (${c.sources.map(rssOutletNameBlock).join(', ')})`).join('; ')}`
  const outlets = digest.sources.map(rssOutletNameBlock).join(', ')
  return (
    <button
      type="button"
      aria-current={active || undefined}
      onClick={() => onOpen(entry)}
      onKeyDown={onKeyDown}
      className={cn(ROW_CLASS, active ? SELECTED_ITEM_CLASS_BLOCK : cn('hover:bg-muted/60', FOCUS_RING_CLASS_BLOCK))}
    >
      <span className="flex w-[18px] shrink-0 justify-center pt-0.5"><Layers className="h-3.5 w-3.5 text-tone-violet-vivid" aria-hidden /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-reading font-semibold leading-snug">From other sources</span>
        <span className={cn('mt-0.5 line-clamp-2 text-body leading-snug', active ? 'text-foreground/80' : 'text-muted-foreground')}>{lead}</span>
        <span className={cn('mt-1 block truncate text-label leading-tight', active ? 'text-foreground/80' : 'text-muted-foreground')} title={outlets}>
          {countBlock(digest.sources.length, 'outlet', 'outlets')}: {outlets}
        </span>
      </span>
    </button>
  )
}

// Memoised: moving the selection re-renders only the two rows whose
// `isSelected` changed, not every row of the day.
const RssReadingRowBlock = memo(function RssReadingRowBlock({
  item, read, rowId, place, sourceName, alsoInLabel, alsoInTitle, isSelected, removal, copiesGoing,
  handleItemClick, onItemKeyDown, registerItemButton, tagColors,
}: {
  item: RssFeedItemBlock
  /** The story is read once any copy of it is */
  read: boolean
  rowId: string
  place: number
  sourceName: string | null
  /** "+2 sources", or the feeds the same article is also in */
  alsoInLabel?: string
  alsoInTitle?: string
  isSelected: boolean
  /** While removing read articles: whether this one goes */
  removal: 'picked' | 'kept' | null
  /** Of its copies in other feeds, how many go */
  copiesGoing: number
  handleItemClick: (item: RssFeedItemBlock, rowId: string) => void
  onItemKeyDown: (rowId: string, event: KeyboardEvent<HTMLButtonElement>) => void
  registerItemButton: (rowId: string, node: HTMLButtonElement | null) => void
  tagColors: Record<string, string>
}) {
  // Selected reads at full strength; read is quieter, never faint (4.5:1)
  const quiet = read && !isSelected && !removal
  const soft = isSelected || removal === 'picked' ? 'text-foreground/80' : 'text-muted-foreground'
  const title = item.title || '(Untitled)'
  const summary = item.aiSummary ? item.aiSummary.text.replace(/\n/g, ' ') : item.description
  const at = item.pubDate ? rssTimeTextBlock(item.pubDate) : ''
  return (
    <button
      type="button"
      ref={node => { registerItemButton(rowId, node) }}
      aria-current={isSelected || undefined}
      aria-pressed={removal ? removal === 'picked' : undefined}
      onClick={() => handleItemClick(read && !item.read ? { ...item, read: true } : item, rowId)}
      onKeyDown={event => onItemKeyDown(rowId, event)}
      className={cn(
        // No colour transition: the selection must land the moment a key is pressed
        ROW_CLASS,
        isSelected ? SELECTED_ITEM_CLASS_BLOCK : FOCUS_RING_CLASS_BLOCK,
        !isSelected && removal !== 'picked' && 'hover:bg-muted/60',
        removal === 'picked' && 'bg-destructive-vivid/10 hover:bg-destructive-vivid/15',
      )}
    >
      <span className={cn('flex w-[18px] shrink-0 flex-col items-center gap-1 pt-0.5 text-caption leading-tight tabular-nums', soft)}>
        {removal
          ? removal === 'picked' ? <APP_ICONS.delete className="mt-px h-3.5 w-3.5 text-destructive" aria-label="Will be removed" /> : <Circle className="mt-px h-3.5 w-3.5" aria-label="Stays" />
          : <>
              {place}
              {read ? <Check className="h-3 w-3" aria-label="Read" /> : <span role="img" aria-label="Unread" className="mt-0.5 h-2 w-2 rounded-full bg-info-vivid" />}
            </>}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-start gap-2.5">
          {/* The semibold twin holds the height, so a title that turns lighter when read never shortens its row */}
          <span data-title={title} className="grid min-w-0 flex-1 text-reading leading-snug after:invisible after:col-start-1 after:row-start-1 after:line-clamp-3 after:font-semibold after:content-[attr(data-title)]">
            <span className={cn('col-start-1 row-start-1 line-clamp-3', quiet ? 'text-muted-foreground' : 'font-semibold text-foreground', removal === 'picked' && 'line-through decoration-destructive')}>{title}</span>
          </span>
          <span className={cn('shrink-0 whitespace-nowrap pt-px text-label tabular-nums', soft)} title={at}>{rssAgeTextBlock(item.pubDate)}</span>
        </span>
        {/* The AI's summary when it has read the article; otherwise the feed's own teaser */}
        {summary && (
          <span className={cn('mt-0.5 line-clamp-2 text-body leading-snug', soft)}>
            {item.aiSummary && <span className="rounded bg-tone-violet-vivid/15 px-1 py-px text-micro font-bold text-tone-violet-strong" title={`Summary by ${item.aiSummary.model || 'AI'}`}>AI</span>}{item.aiSummary && ' '}
            {summary}
          </span>
        )}
        <span className={cn('mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-label leading-tight empty:hidden', soft)}>
          {sourceName && <span className="min-w-0 truncate">{sourceName}</span>}
          {alsoInLabel && <span className="min-w-0 truncate" title={alsoInTitle}>{alsoInLabel}</span>}
          {copiesGoing > 0 && <span className="shrink-0 text-destructive">{countBlock(copiesGoing, 'copy goes', 'copies go')}</span>}
          {item.keep && <Bookmark className="h-3 w-3 shrink-0 fill-warning-vivid text-warning-vivid" aria-label="Kept" />}
          {item.important && <Star className="h-3 w-3 shrink-0 fill-tone-rose-vivid text-tone-rose-vivid" aria-label="Important" />}
          {item.tags?.map(tag => (
            <TagLabelBlock key={tag} tag={tag} color={tagColors[tagLookupKeyBlock(tag)]} />
          ))}
          <RssItemAnnotationMarksBlock itemId={item.id} />
        </span>
      </span>
    </button>
  )
})
