// The small parts of the feed's timeline (RssTimelineBlock).

import { Check, X } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { RSS_PULL_ARMED_PX_BLOCK, RSS_PULL_MAX_PX_BLOCK } from '@/components/lego_blocks/hooks/shared/useRssTimelinePullBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { SpinnerBlock } from '@/components/lego_blocks/units/ui/SpinnerBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { cn } from '@/lib/utils'
import type { RssFeedResultBlock } from '@/services/lego_blocks/units/rssFeedBlock'

/** Sits above the sticky header in the scroller's own coordinate space, so on
 *  iOS it rides the rubber-band down with the content. */
export function RssTimelinePullBlock({ distance, refreshing }: { distance: number; refreshing: boolean }) {
  const active = refreshing || distance > 0
  if (!active) return null
  const armed = distance >= RSS_PULL_ARMED_PX_BLOCK
  return (
    <div
      className="pointer-events-none flex items-center justify-center overflow-hidden transition-[height] duration-150"
      style={{ height: refreshing ? 44 : Math.min(distance, RSS_PULL_MAX_PX_BLOCK) }}
      aria-hidden={!refreshing}
      aria-live="polite"
    >
      {refreshing ? <SpinnerBlock className="h-4 w-4 text-muted-foreground" /> : (
        <APP_ICONS.loading
          className={cn('h-4 w-4 text-muted-foreground transition-transform', armed && 'text-primary')}
          style={{ transform: `rotate(${distance * 4}deg)`, opacity: Math.min(distance / 24, 1) }}
        />
      )}
    </div>
  )
}

/** The sources in a row that slides sideways, "For you" first. */
export function RssTimelineSourceTabsBlock({ sources, chosen, onChoose, listed = false }: {
  sources: { id: string; title: string }[]
  chosen: string
  onChoose: (id: string) => void
  /** The sources stand in a list beside this already: these are for a pane too narrow to show it (RssReadingSourcesBlock goes at the same width). */
  listed?: boolean
}) {
  // A source chosen while the pane was narrow is not left without its tab.
  const beside = listed && chosen === '__all__'
  return (
    <div
      role="tablist"
      aria-label="RSS sources"
      className={cn('flex min-w-0 flex-1 gap-5 overflow-x-auto overflow-y-hidden overscroll-x-contain touch-pan-x [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden', beside && '[@container(min-width:700.02px)]:invisible')}
    >
      <SourceTab active={chosen === '__all__'} label="For you" onClick={() => onChoose('__all__')} />
      {sources.map(source => (
        <SourceTab key={source.id} active={chosen === source.id} label={source.title} onClick={() => onChoose(source.id)} />
      ))}
    </div>
  )
}

function SourceTab({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        'relative shrink-0 px-0.5 pb-2.5 text-title font-semibold transition-colors',
        active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground/80',
      )}
    >
      {label}
      {active && <span className="absolute inset-x-0 -bottom-px h-[3px] rounded-full bg-primary" />}
    </button>
  )
}

/** In place of the sources while articles are being picked. */
export function RssTimelineSelectionBarBlock({ count, onMarkRead, onLeave }: { count: number; onMarkRead: () => void; onLeave: () => void }) {
  return (
    <div className="flex items-center gap-2 px-4 py-2">
      <span role="status" className="min-w-0 flex-1 truncate text-body font-medium">
        {count === 0 ? 'Select articles' : `${count} selected`}
      </span>
      <Button
        type="button"
        onClick={onMarkRead}
        disabled={count === 0}
        size="sm"
      >
        <Check />
        Mark read
      </Button>
      <IconButtonBlock icon={X} label="Leave selection mode" onClick={onLeave} />
    </div>
  )
}

/** A feed that fails used to just vanish. This says so instead. */
export function RssTimelineFailedFeedsBlock({ failedFeeds }: { failedFeeds: RssFeedResultBlock[] }) {
  if (failedFeeds.length === 0) return null
  return (
    <div className="flex items-start gap-2.5 border-b border-border/60 bg-destructive-vivid/5 px-4 py-3">
      <APP_ICONS.error className="mt-0.5 h-4 w-4 shrink-0 text-destructive-strong" />
      <div className="min-w-0 text-body leading-5">
        <div className="font-medium text-destructive-strong">
          {failedFeeds.length === 1
            ? `${failedFeeds[0].feedTitle} didn't load`
            : `${failedFeeds.length} feeds didn't load`}
        </div>
        <div className="mt-0.5 truncate text-muted-foreground">
          {failedFeeds.length === 1
            ? failedFeeds[0].error
            : failedFeeds.map(feed => feed.feedTitle).join(', ')}
        </div>
      </div>
    </div>
  )
}
