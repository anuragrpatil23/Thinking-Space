import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { useMemo, useState, type CSSProperties } from 'react'
import { Bookmark, SkipForward, Undo2 } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import RssSourceAvatarBlock from '@/components/lego_blocks/units/RssSourceAvatarBlock'
import { rssAlsoInLabelBlock } from '@/services/lego_blocks/units/rssDuplicateBlock'
import { rssSourceHueBlock, type RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { hasTagBlock, tagColorClassBlock, tagColorStyleBlock, tagLookupKeyBlock } from '@/services/lego_blocks/units/tagBlock'
import { cn } from '@/lib/utils'

// One card of the reels (RssReelsBlock): an article, the whole screen.

/** One article, full viewport. */
export default function RssReelCardBlock({
  item, feedTitle, alsoIn, active, onOpen, onToggleSaved, onKeepUnread, keptUnread,
  presetTags, tagColors, onToggleTag, onSkipToNextUnread, hasNextUnread,
}: {
  item: RssFeedItemBlock
  feedTitle: string
  alsoIn?: string[]
  /** Only the centred card decodes its image, so a flick past a card never
   *  pays for a bitmap the reader did not stop on. */
  active: boolean
  onOpen: () => void
  onToggleSaved: () => void
  onKeepUnread: () => void
  keptUnread: boolean
  presetTags: string[]
  tagColors: Record<string, string>
  onToggleTag: (tag: string) => void
  onSkipToNextUnread: () => void
  /** Hidden rather than disabled when nothing is unread — a permanently dead
   *  control on a card that fills the screen is just noise. */
  hasNextUnread: boolean
}) {
  const [imageFailed, setImageFailed] = useState(false)
  const [imageShown, setImageShown] = useState(false)
  const showImage = Boolean(item.imageUrl) && !imageFailed && active
  // Text-only feeds are the common case, not the exception — a reels card that
  // only works with art would look broken for most sources. The fallback is a
  // deliberate typographic treatment on the source's own hue, not a grey box.
  const hue = useMemo(() => rssSourceHueBlock(feedTitle), [feedTitle])
  const alsoInLabel = rssAlsoInLabelBlock(alsoIn)
  const date = item.pubDate ? new Date(item.pubDate) : null
  const dateLabel = date && !Number.isNaN(date.getTime())
    ? date.toLocaleString(appLocaleBlock(), {
      month: 'short', day: 'numeric',
      ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
      hour: 'numeric', minute: '2-digit',
    })
    : ''

  return (
    <>
      {/* The source's own colour, quiet, under every card: the whole ground
          of a story without a photo, and what a photo fades into. */}
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(170deg, hsl(${hue} 45% 22%) 0%, hsl(${hue} 40% 11%) 60%, hsl(${(hue + 28) % 360} 35% 8%) 100%)` }}
      />

      {/* One column: phone width, centred on the iPad, so lines stay short */}
      <div className="relative mx-auto flex min-h-0 w-full max-w-[600px] flex-1 flex-col" style={{ '--ltm-reel-photo': 'min(42svh, 400px)' } as CSSProperties}>
      {showImage && (
        // The photo is shown clear at the top and fades into the ground at its
        // foot; a short shade at its head keeps the date bar readable. It loads
        // only for the card on screen and fades in once it has (IOS-MEMORY.md).
        <div className="absolute inset-x-0 top-0 h-[var(--ltm-reel-photo)] overflow-hidden [mask-image:linear-gradient(to_bottom,#000_62%,transparent)]">
          <img
            src={item.imageUrl ?? ''}
            alt=""
            decoding="async"
            onLoad={() => setImageShown(true)}
            onError={() => setImageFailed(true)}
            className={cn('h-full w-full object-cover transition-opacity duration-200 ease-out motion-reduce:transition-none', imageShown ? 'opacity-100' : 'opacity-0')}
          />
          <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/50 to-transparent" />
        </div>
      )}

      {/* Content */}
      <div className={cn(
        'relative flex min-h-0 flex-1 flex-col justify-start overflow-hidden pl-5 pr-20 text-white pb-[calc(env(safe-area-inset-bottom,0px)+5rem)]',
        // Under a photo the story starts where the photo fades out
        showImage ? 'pt-[calc(var(--ltm-reel-photo)-2.5rem)]' : 'pt-[var(--ltm-reels-top,1.5rem)]',
      )}>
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
                    'inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-3 py-1.5 text-label font-medium transition-[transform,background-color,border-color,color] duration-150 ease-out active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100',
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
          <APP_ICONS.openOutside className="h-5 w-5" />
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
        // A press answers at once: the button gives under the finger
        'grid h-11 w-11 place-items-center rounded-full border backdrop-blur-sm transition-[transform,background-color] duration-150 ease-out active:scale-90 motion-reduce:transition-none motion-reduce:active:scale-100',
        active ? 'border-white/70 bg-white/25' : 'border-white/20 bg-black/25',
      )}>
        {children}
      </span>
      <span className="text-micro text-white/70">{label}</span>
    </button>
  )
}
