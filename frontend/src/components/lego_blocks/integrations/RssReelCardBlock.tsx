import { useMemo, useState } from 'react'
import { Bookmark, ExternalLink, SkipForward, Undo2 } from 'lucide-react'
import RssSourceAvatarBlock from '@/components/lego_blocks/units/RssSourceAvatarBlock'
import { rssAlsoInLabelBlock, rssSourceHueBlock, type RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { hasTagBlock, tagColorClassBlock, tagColorStyleBlock, tagLookupKeyBlock } from '@/services/lego_blocks/units/tagBlock'
import { cn } from '@/lib/utils'

// One card of the reels (RssReelsBlock): an article, the whole screen.

/** One article, full viewport. */
export default function RssReelCardBlock({
  item, feedTitle, alsoIn, active, position, total, onOpen, onToggleSaved, onKeepUnread, keptUnread,
  read, presetTags, tagColors, onToggleTag, onSkipToNextUnread, hasNextUnread,
}: {
  item: RssFeedItemBlock
  feedTitle: string
  alsoIn?: string[]
  /** Only the centred card decodes its image, so a flick past a card never
   *  pays for a bitmap the reader did not stop on. */
  active: boolean
  position: number
  total: number
  onOpen: () => void
  onToggleSaved: () => void
  onKeepUnread: () => void
  keptUnread: boolean
  /** Whether the article is already read. Swiping is what marks it, so the card
   *  has to show the result — otherwise the one action the mode is built around
   *  produces no visible feedback. */
  read: boolean
  presetTags: string[]
  tagColors: Record<string, string>
  onToggleTag: (tag: string) => void
  onSkipToNextUnread: () => void
  /** Hidden rather than disabled when nothing is unread — a permanently dead
   *  control on a card that fills the screen is just noise. */
  hasNextUnread: boolean
}) {
  const [imageFailed, setImageFailed] = useState(false)
  const showImage = Boolean(item.imageUrl) && !imageFailed && active
  // Text-only feeds are the common case, not the exception — a reels card that
  // only works with art would look broken for most sources. The fallback is a
  // deliberate typographic treatment on the source's own hue, not a grey box.
  const hue = useMemo(() => rssSourceHueBlock(feedTitle), [feedTitle])
  const alsoInLabel = rssAlsoInLabelBlock(alsoIn)
  const date = item.pubDate ? new Date(item.pubDate) : null
  const dateLabel = date && !Number.isNaN(date.getTime())
    ? date.toLocaleString(undefined, {
      month: 'short', day: 'numeric',
      ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
      hour: 'numeric', minute: '2-digit',
    })
    : ''

  return (
    <>
      {/* Backdrop */}
      <div className="absolute inset-0 overflow-hidden">
        {showImage ? (
          <>
            <img
              src={item.imageUrl ?? ''}
              alt=""
              decoding="async"
              onError={() => setImageFailed(true)}
              className="h-full w-full object-cover"
            />
            {/* Legibility scrim — the text sits on unpredictable photography,
                so the gradient is what guarantees contrast, not the image.
                Dark end is at the top, where the copy now lives. */}
            <div className="absolute inset-0 bg-gradient-to-b from-black/90 via-black/55 to-black/25" />
          </>
        ) : (
          <div
            className="h-full w-full"
            style={{
              background:
                `linear-gradient(160deg, hsl(${hue} 62% 32%) 0%, hsl(${hue} 55% 16%) 55%, hsl(${(hue + 28) % 360} 45% 10%) 100%)`,
            }}
          />
        )}
      </div>

      {/* Content */}
      <div className="relative flex min-h-0 flex-1 flex-col justify-start overflow-hidden pl-5 pr-20 pt-[var(--ltm-reels-top,1.5rem)] text-white pb-[calc(env(safe-area-inset-bottom,0px)+5rem)]">
        <div className="flex items-center gap-2 text-body">
          <RssSourceAvatarBlock
            link={item.link}
            feedTitle={feedTitle}
            className="h-7 w-7 border-white/25 text-caption"
            imgClassName="h-4 w-4"
          />
          <span className="min-w-0 truncate font-semibold">{feedTitle}</span>
          {dateLabel && (
            <>
              <span aria-hidden className="text-white/50">·</span>
              <time className="shrink-0 text-white/70">{dateLabel}</time>
            </>
          )}
        </div>
        {alsoInLabel && (
          <div className="mt-1 truncate pl-9 text-label text-white/60">{alsoInLabel}</div>
        )}

        <button type="button" onClick={onOpen} className="mt-3 flex min-h-0 flex-1 flex-col text-left">
          <h2 className={cn(
            'shrink-0 font-semibold leading-[1.15] tracking-[-0.01em]',
            // Short headlines get to be posters; long ones step down so they
            // still fit without truncation doing the design's job.
            item.title.length < 70 ? 'text-3xl' : item.title.length < 130 ? 'text-page' : 'text-heading',
          )}>
            {item.title}
          </h2>
          {item.description && (
            // Full-text feeds (Slashdot and friends) put the whole article in
            // `description` — the parser already prefers `content` over the
            // summary. A fixed line clamp threw that away, so the body claims
            // whatever height the card has left and fades out where it runs
            // over, which is as much as fits without a second scroll axis.
            <p className="ltm-reels-body mt-3 min-h-0 flex-1 overflow-hidden text-title leading-relaxed text-white/80">
              {item.description}
            </p>
          )}
        </button>

        {/* Tag bar. In the flow directly under the body rather than pinned to
            the card's bottom edge: that edge is iOS chrome — home indicator and
            the app-switcher banner sit on it — so a pinned row was unreachable.
            The body above is the flex child that gives, so the chips hold this
            position no matter how long the article runs.

            Outside the open button above, because a tag tap files the article,
            it does not open it. `color-scheme: dark` is load-bearing:
            tagColorStyleBlock resolves through light-dark(), and this card is
            dark whatever the app theme, so without it a light-themed app paints
            light chips onto a dark card. */}
        {presetTags.length > 0 && (
          <div
            className="ltm-reels-tags mt-4 flex shrink-0 gap-1.5 overflow-x-auto overscroll-x-contain pb-0.5 touch-pan-x [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
            style={{ colorScheme: 'dark' }}
          >
            {presetTags.map(tag => {
              const selected = hasTagBlock(item.tags ?? [], tag)
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onToggleTag(tag)}
                  aria-pressed={selected}
                  title={selected ? `Remove ${tag}` : `Add ${tag}`}
                  className={cn(
                    'inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-3 py-1.5 text-label font-medium transition-colors',
                    tagColorClassBlock(tag, selected ? 'selected' : 'unselected'),
                    // The unselected chip is an outline over photography, which
                    // the palette never had to survive — lift it so it reads on
                    // a bright image without competing with a selected chip.
                    !selected && 'border-white/35 bg-black/25 text-white/85 backdrop-blur-sm',
                  )}
                  style={tagColorStyleBlock(tag, selected ? 'selected' : 'unselected', tagColors[tagLookupKeyBlock(tag)])}
                >
                  {tag}
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* Status stack: where you are in the day, and what this card is. Both are
          facts about the card rather than actions on it, so they sit apart from
          the action rail, on the same right-hand axis. */}
      <div className="absolute right-3 top-[calc(var(--ltm-reels-top,1.5rem)-0.5rem)] flex flex-col items-end gap-1.5">
        {position > 0 && (
          <span className="rounded-full border border-white/20 bg-black/30 px-2.5 py-1 text-caption font-medium tabular-nums text-white/80 backdrop-blur-sm">
            {position}/{total}
          </span>
        )}
        <span
          className={cn(
            'rounded-full px-2 py-0.5 text-micro font-semibold',
            read ? 'bg-success-solid/90 text-white' : 'bg-white/90 text-black',
          )}
        >
          {read ? 'Read' : 'New'}
        </span>
      </div>

      {/* Action rail — the familiar reels affordance, and deliberately buttons
          rather than horizontal swipes: a left/right drag here would fight the
          iOS interactive-pop edge gesture. */}
      <div className="absolute bottom-24 right-3 flex flex-col items-center gap-3.5 text-white">
        {/* Position in the queue. Reading an inbox down is a finite task, so the
            card says how much of it is left — this is the one number that makes
            a deck feel bounded rather than endless. It sits with the controls
            rather than in the meta row so the right edge owns every per-card
            affordance, and at rail width rather than the 10px it started at. */}
        {hasNextUnread && (
          <RailButton
            label="Next new"
            active={false}
            onClick={onSkipToNextUnread}
          >
            <SkipForward className="h-5 w-5" />
          </RailButton>
        )}
        <RailButton
          label="Read"
          active={false}
          onClick={onOpen}
        >
          <ExternalLink className="h-5 w-5" />
        </RailButton>
        <RailButton
          label={item.keep ? 'Saved' : 'Save'}
          active={item.keep}
          onClick={onToggleSaved}
        >
          <Bookmark className={cn('h-5 w-5', item.keep && 'fill-current')} />
        </RailButton>
        <RailButton
          label={keptUnread ? 'Kept' : 'Unread'}
          active={keptUnread}
          onClick={onKeepUnread}
        >
          <Undo2 className="h-5 w-5" />
        </RailButton>
      </div>
    </>
  )
}

function RailButton({
  label, active, onClick, children,
}: {
  label: string
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      className="ltm-touch-target flex flex-col items-center gap-1"
    >
      <span className={cn(
        'grid h-11 w-11 place-items-center rounded-full border backdrop-blur-sm transition-colors',
        active ? 'border-white/70 bg-white/25' : 'border-white/20 bg-black/25',
      )}>
        {children}
      </span>
      <span className="text-micro text-white/70">{label}</span>
    </button>
  )
}
