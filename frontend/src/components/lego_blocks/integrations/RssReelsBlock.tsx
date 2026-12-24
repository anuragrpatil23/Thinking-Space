import { useMemo, type CSSProperties, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import { useRssDeckBlock } from '@/components/lego_blocks/hooks/shared/useRssDeckBlock'
import { useRssDeckCursorBlock } from '@/components/lego_blocks/hooks/shared/useRssDeckCursorBlock'
import { useRssDeckDaysBlock } from '@/components/lego_blocks/hooks/shared/useRssDeckDaysBlock'
import { useRssDeckPhotosBlock } from '@/components/lego_blocks/hooks/shared/useRssDeckPhotosBlock'
import { EmptyStateBlock, LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { rssNextUnreadIndexBlock } from '@/services/lego_blocks/units/rssDeckBlock'
import type { RssFeedItemBlock, RssFeedResultBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import RssReelCardBlock from './RssReelCardBlock'
import { RssReelsDateBarBlock } from './RssReelsDateBarBlock'

/** How many cards either side of the active one stay mounted. Every card is a
 *  full viewport with a full-bleed image, so an unwindowed list is the exact
 *  shape IOS-MEMORY.md warns about — decoded bitmaps for the whole backlog is
 *  a WebContent kill, not a slow scroll. Two is enough that a fast flick never
 *  lands on an unmounted card. */
const WINDOW_RADIUS = 2

interface RssReelsBlockProps {
  feeds: RssFeedResultBlock[]
  loadingFeedIds: Set<string>
  /** Tag vocabulary from RSS preferences — the chips the card offers. */
  presetTags: string[]
  tagColors: Record<string, string>
  onOpen: (item: RssFeedItemBlock) => void
  onMarkRead: (items: RssFeedItemBlock[]) => void
  onUnmarkRead: (item: RssFeedItemBlock) => void
  onToggleSaved: (item: RssFeedItemBlock) => void
  onToggleTag: (item: RssFeedItemBlock, tag: string) => void
  /** The deck runs under the status bar (iPhone): the date bar floats over
   *  the card instead of sitting above it as a solid strip. */
  fullBleed?: boolean
  /** The panel's controls, carried in the floating date bar when full-bleed. */
  headerActions?: ReactNode
}

/**
 * Full-screen, one-article-per-card vertical deck — the "reels" reading mode.
 *
 * The point is not the aesthetic: it is that read state stops being a guess.
 * The timeline infers a read from a 60%-visibility dwell timer, which is
 * ambiguous enough that it needs unmark-suppression machinery to stay honest.
 * Here a card owns the whole viewport, so *advancing past it* is an
 * unambiguous disposition — the article was on screen alone, and the reader
 * chose to leave. Nothing is marked while a card is centred; the mark is made
 * for the card you just left.
 */
export default function RssReelsBlock({
  fullBleed = false,
  headerActions,
  feeds,
  loadingFeedIds,
  presetTags,
  tagColors,
  onOpen,
  onMarkRead,
  onUnmarkRead,
  onToggleSaved,
  onToggleTag,
}: RssReelsBlockProps) {
  const deck = useRssDeckBlock(feeds)
  const { entries } = deck
  const cursor = useRssDeckCursorBlock({ entries, onMarkRead })
  const { activeIndex } = cursor
  const days = useRssDeckDaysBlock(entries, activeIndex)
  useRssDeckPhotosBlock(entries, activeIndex)
  const nextUnreadIndex = useMemo(() => rssNextUnreadIndexBlock(entries, activeIndex), [entries, activeIndex])
  const loading = loadingFeedIds.size > 0

  if (entries.length === 0) {
    if (!loading) {
      return (
        <EmptyStateBlock
          fill done
          icon={Check}
          title="Inbox clear"
          description="Nothing unread. Pull a refresh from the timeline view to fetch more."
        />
      )
    }
    return (
      <div className="flex min-h-0 flex-1 flex-col"><LoadingStateBlock shape="pane" label="Reading your feeds" /></div>
    )
  }

  const windowStart = Math.max(0, activeIndex - WINDOW_RADIUS)
  const windowEnd = Math.min(entries.length - 1, activeIndex + WINDOW_RADIUS)

  // Where a card's content starts. Full-bleed, it clears the clock and the
  // floating date bar; otherwise the bar sits above the deck.
  const deckStyle = {
    '--ltm-reels-top': fullBleed && !days.pickerOpen ? 'calc(var(--ltm-safe-top, 0px) + 3.75rem)' : '1.5rem',
  } as CSSProperties

  return (
    <div className="relative flex min-h-0 flex-1 flex-col" style={deckStyle}>
      <RssReelsDateBarBlock
        days={days}
        deck={deck}
        fullBleed={fullBleed}
        headerActions={headerActions}
        onPickDay={(dayKey) => {
          const index = days.startOfDay.get(dayKey)
          if (index === undefined) return
          days.setPickerOpen(false)
          cursor.jumpTo(index)
        }}
        onFilter={(filter) => {
          cursor.restart()
          deck.changeFilter(filter)
        }}
        onSource={(feedId) => {
          cursor.restart()
          deck.toggleSource(feedId)
        }}
      />

      <div className="relative min-h-0 flex-1">
      <div
        ref={cursor.attachScroller}
        className="ltm-reels-scroller h-full overflow-y-auto overscroll-contain"
      >
        {entries.map((entry, index) => {
          const mounted = index >= windowStart && index <= windowEnd
          return (
            <section
              key={entry.item.id}
              // Dark even before its card mounts: cards far from the reader
              // are empty sections, and a fast swipe showed them as light gaps.
              className="ltm-reels-card relative flex h-full w-full flex-col bg-black"
            >
              {mounted ? (
                <RssReelCardBlock
                  item={entry.item}
                  feedTitle={entry.feedTitle}
                  alsoIn={entry.alsoIn}
                  active={index === activeIndex}
                  onOpen={() => onOpen(entry.item)}
                  onToggleSaved={() => onToggleSaved(entry.item)}
                  presetTags={presetTags}
                  tagColors={tagColors}
                  onToggleTag={(tag) => onToggleTag(entry.item, tag)}
                  onSkipToNextUnread={() => { if (nextUnreadIndex !== null) cursor.jumpTo(nextUnreadIndex) }}
                  hasNextUnread={nextUnreadIndex !== null}
                  onKeepUnread={() => {
                    cursor.keepUnread(entry.item.id)
                    onUnmarkRead(entry.item)
                  }}
                  keptUnread={cursor.isKeptUnread(entry.item.id)}
                />
              ) : null}
            </section>
          )
        })}
      </div>
      </div>
    </div>
  )
}
