// F9's Feed, the list by day: days, then sources (or themes), one row per story,
// with the sources as notebook tabs beside it and the sources menu in its bar.

import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { ChevronRight, Layers } from 'lucide-react'
import RssFeedItemRowBlock from './RssFeedItemRowBlock'
import { rssRowIdBlock, type RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { rssDayLabelBlock, rssOutletNameBlock, rssStoryOthersLabelBlock, type RssDayInboxBlock, type RssThemeDigestBlock } from '@/services/lego_blocks/units/rssStoryBlock'
import { cn } from '@/lib/utils'

/** A theme's digest as opened from the list: its key, the label the list shows, the digest. */
export interface RssThemeDigestEntryBlock {
  key: string
  theme: string
  digest: RssThemeDigestBlock
}

// The sources as a notebook's divider tabs, standing out of the list's left
// edge: "All" first, then each source with its unread count, the text running
// up the tab. One source at a time (the Sources menu still picks several); the
// chosen tab is white like the page it opens. Scrolls when there are many.
export function RssSourceTabsBlock({ feeds, chosen, onChange }: {
  feeds: Array<{ feedId: string; feedTitle: string; items: RssFeedItemBlock[] }>
  chosen: string[]
  onChange: (feedIds: string[]) => void
}) {
  const only = chosen.length === 1 ? chosen[0] : null
  const tabs = [
    { id: null as string | null, title: 'All', unread: feeds.reduce((n, f) => n + f.items.filter(i => !i.read).length, 0) },
    // Your sources' own order, so a tab never moves as its count changes
    ...feeds.map(f => ({ id: f.feedId as string | null, title: f.feedTitle.replace(/\s*[-:–].*$/, '').replace(/\s*\(.*\)$/, ''), unread: f.items.filter(i => !i.read).length })),
  ]
  const columnRef = useRef<HTMLDivElement>(null)
  // The chosen tab scrolled into view whenever the choice changes
  useEffect(() => {
    columnRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [only, chosen.length])
  return (
    // The scroller is wider than the column and clipped, so its scrollbar falls
    // outside what shows; the tabs keep a fixed 30px track flush against the card
    <div className="h-full overflow-hidden [mask-image:linear-gradient(to_bottom,black,black_calc(100%-24px),transparent)]">
    <div className="h-full w-[calc(100%+40px)] overflow-y-auto">
    <div ref={columnRef} className="flex w-[30px] flex-col items-end gap-1 pb-8 pt-1" role="tablist" aria-label="Sources" aria-orientation="vertical">
      {tabs.map(t => {
        const active = t.id === null ? chosen.length === 0 : only === t.id
        return (
          <button
            key={t.id ?? 'all'}
            type="button"
            role="tab"
            aria-selected={active}
            title={`${t.title}${t.unread ? ` · ${t.unread} unread` : ''}`}
            onClick={() => onChange(t.id === null || active ? [] : [t.id])}
            className={cn(
              'flex shrink-0 items-center gap-1.5 rounded-r-lg py-2.5 pl-1 pr-1.5 text-caption font-medium transition-colors [writing-mode:vertical-rl] rotate-180',
              active
                // The open tab: the list's own selection colour, so it reads as chosen in light and dark alike
                ? 'relative z-10 w-[30px] bg-[var(--ltm-explorer-selected-color,#c73773)] text-white focus:outline-none'
                : 'w-[26px] bg-border/70 text-muted-foreground hover:bg-border hover:text-foreground',
            )}
          >
            <span className="max-h-[96px] truncate">{t.title}</span>
            {t.unread > 0 && <span className={cn('tabular-nums', active ? 'text-white/75' : 'text-muted-foreground/70')}>{t.unread}</span>}
          </button>
        )
      })}
    </div>
    </div>
    </div>
  )
}

// Which sources the day inbox shows: a pill beside Unread that opens a small
// menu of sources to tick; the choice holds on every day.
export function RssSourceFilterBlock({ options, chosen, onChange }: {
  options: Array<{ feedId: string; title: string }>
  chosen: string[]
  onChange: (feedIds: string[]) => void
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent) => { if (!rootRef.current?.contains(event.target as Node)) setOpen(false) }
    const escape = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  const chosenSet = new Set(chosen)
  const active = options.filter(option => chosenSet.has(option.feedId))
  const sorted = [...options].sort((a, b) => a.title.localeCompare(b.title))
  const toggle = (feedId: string) => onChange(chosenSet.has(feedId) ? chosen.filter(id => id !== feedId) : [...chosen, feedId])
  const label = active.length === 0 ? 'Sources' : active.length === 1 ? active[0].title : `${active.length} sources`
  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen(prev => !prev)}
        title={active.length > 0 ? active.map(option => option.title).join(', ') : 'Show only some sources'}
        className={cn('max-w-[120px] truncate rounded-md px-2 py-1 text-caption font-medium', active.length > 0 && '!bg-border/80 !text-foreground dark:!text-white')}
      >
        {label}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-30 mt-1 w-64 max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg bg-card text-label shadow-menu">
          <div className="flex items-center justify-between border-b-[0.5px] border-border/60 px-3 py-2">
            <span className="font-semibold text-foreground/80">Show sources</span>
            <button type="button" onClick={() => onChange([])} disabled={active.length === 0} className="!text-link hover:!text-info-strong disabled:!text-muted-foreground/45">All</button>
          </div>
          <div className="max-h-72 overflow-y-auto py-1">
            {sorted.map(option => (
              <label key={option.feedId} className="flex cursor-pointer items-center gap-2.5 px-3 py-1.5 hover:bg-muted">
                <input type="checkbox" checked={chosenSet.has(option.feedId)} onChange={() => toggle(option.feedId)} className="h-3.5 w-3.5 accent-[var(--ltm-explorer-selected-color,#c73773)]" />
                <span className="truncate text-foreground/80">{option.title}</span>
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Day inbox — native: days, then sources, one row per story
// ---------------------------------------------------------------------------

export function RssDayListBlock({
  days,
  dayTotals,
  foldedDays,
  toggleDayFolded,
  foldedSources,
  toggleSourceFolded,
  onSourceFilter,
  selectedItemId,
  handleItemClick,
  onItemKeyDown,
  registerItemButton,
  tagColors,
  onOpenDigest,
  onDigestKeyDown,
  activeDigestKey,
}: {
  days: RssDayInboxBlock[]
  /** The day's whole counts when Unread hides some rows */
  dayTotals: Map<string, { stories: number; unread: number }> | null
  foldedDays: Set<string>
  toggleDayFolded: (day: string) => void
  foldedSources: Set<string>
  toggleSourceFolded: (key: string) => void
  onSourceFilter: (feedIds: string[]) => void
  selectedItemId: string | null
  handleItemClick: (item: RssFeedItemBlock, rowId: string) => void
  onItemKeyDown: (rowId: string, event: KeyboardEvent<HTMLButtonElement>) => void
  registerItemButton: (rowId: string, node: HTMLButtonElement | null) => void
  tagColors: Record<string, string>
  onOpenDigest?: (entry: RssThemeDigestEntryBlock) => void
  onDigestKeyDown?: (groupKey: string, event: KeyboardEvent<HTMLButtonElement>) => void
  activeDigestKey: string | null
}) {
  const now = new Date()
  if (days.length === 0) {
    return <div className="px-4 py-8 text-center text-body text-muted-foreground">Nothing here.</div>
  }
  return (
    <>
      {days.map(day => {
        const folded = foldedDays.has(day.day)
        let idx = 0
        return (
          <section key={day.day}>
            <button
              type="button"
              aria-expanded={!folded}
              onClick={() => toggleDayFolded(day.day)}
              className="sticky top-0 z-10 flex h-9 w-full items-center gap-2 border-b-[0.5px] border-border/60 bg-background/95 px-3 text-left backdrop-blur"
            >
              <ChevronRight className={cn('h-3.5 w-3.5 shrink-0 text-muted-foreground/70 transition-transform', !folded && 'rotate-90')} />
              <span className="min-w-0 flex-1 truncate text-body font-semibold">{rssDayLabelBlock(day.day, now)}</span>
              <span className="shrink-0 text-caption tabular-nums text-muted-foreground">
                {(() => {
                  const total = dayTotals?.get(day.day)
                  const stories = total?.stories ?? day.storyCount
                  const unread = total?.unread ?? day.unreadCount
                  return `${unread > 0 ? `${unread} unread · ` : ''}${stories} ${stories === 1 ? 'story' : 'stories'}`
                })()}
              </span>
            </button>
            {!folded && day.sources.map(source => {
              const key = `${day.day}|${source.feedId}`
              const sourceFolded = foldedSources.has(key)
              const unread = source.stories.filter(story => !story.read).length
              if (sourceFolded) idx += source.stories.length
              return (
              <div key={source.feedId}>
                {/* Stays under the day's header while its stories scroll, until the
                    next source (or theme) takes its place: it is sticky inside its own block */}
                <div className="group sticky top-9 z-[9] flex items-center gap-1.5 bg-card/95 px-3 pb-1 pt-2.5 backdrop-blur">
                  <button
                    type="button"
                    aria-expanded={!sourceFolded}
                    onClick={() => toggleSourceFolded(key)}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-caption font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground/90"
                  >
                    <ChevronRight className={cn('h-3 w-3 shrink-0 transition-transform', !sourceFolded && 'rotate-90')} />
                    <span className="truncate">{source.feedTitle}</span>
                    <span className="shrink-0 font-normal normal-case tracking-normal text-muted-foreground/70">
                      {source.stories.length === 0 && source.digest
                        ? `${source.digest.sources.length} ${source.digest.sources.length === 1 ? 'source' : 'sources'}`
                        : unread > 0 ? `${unread} of ${source.stories.length}` : source.stories.length}
                    </span>
                  </button>
                  {/* A theme is not a source: "only this" filters by outlet */}
                  {!source.feedId.startsWith('theme:') && <button
                    type="button"
                    onClick={() => onSourceFilter([source.feedId])}
                    className="shrink-0 text-caption text-link opacity-0 transition-opacity hover:text-info-strong group-hover:opacity-100"
                    title="Show only this source, on every day"
                  >
                    only this
                  </button>}
                </div>
                {!sourceFolded && source.stories.map(story => {
                  const rowId = rssRowIdBlock(`day:${day.day}`, story.lead.item.id)
                  const others = rssStoryOthersLabelBlock(story)
                  const row = (
                    <RssFeedItemRowBlock
                      key={rowId}
                      item={story.lead.item}
                      readOverride={story.read}
                      rowId={rowId}
                      idx={idx}
                      alsoInLabel={others?.label}
                      alsoInTitle={others?.title}
                      isSelected={selectedItemId === story.lead.item.id}
                      isPendingDelete={false}
                      deleteMode={false}
                      handleItemClick={handleItemClick}
                      onItemKeyDown={onItemKeyDown}
                      registerItemButton={registerItemButton}
                      tagColors={tagColors}
                    />
                  )
                  idx += 1
                  return row
                })}
                {/* After the theme's own articles: what the other sources had on it */}
                {!sourceFolded && source.digest && (onOpenDigest
                  ? <ThemeDigestRowBlock entry={{ key: `${day.day}|${source.feedId}`, theme: source.feedTitle, digest: source.digest }} active={activeDigestKey === `${day.day}|${source.feedId}`} onOpen={onOpenDigest} onKeyDown={onDigestKeyDown ? (e) => onDigestKeyDown(`${day.day}|${source.feedId}`, e) : undefined} />
                  : <ThemeDigestBlock digest={source.digest} />)}
              </div>
              )
            })}
          </section>
        )
      })}
    </>
  )
}


/**
 * A theme's digest from the sources outside the reading list: which of its
 * topics other outlets also carried, and the AI's paragraph on what else
 * happened in the theme. Read after the theme's own articles.
 */
function ThemeDigestBlock({ digest }: { digest: RssThemeDigestBlock }) {
  if (!digest.note && digest.cited.length === 0) return null
  return (
    <div className="mx-3 mb-3 mt-1 rounded-lg bg-muted/50 px-3 py-2.5 text-body leading-snug">
      <p className="text-micro font-semibold uppercase tracking-wide text-muted-foreground">
        From other sources · {digest.sources.length} {digest.sources.length === 1 ? 'outlet' : 'outlets'}
      </p>
      {digest.cited.length > 0 && (
        <ul className="mt-1.5 space-y-1">
          {digest.cited.map(c => (
            <li key={c.topic} className="flex gap-2">
              <span className="min-w-0 flex-1 text-foreground/90">{c.topic}</span>
              <span className="max-w-[55%] shrink-0 truncate text-right text-muted-foreground" title={c.sources.map(rssOutletNameBlock).join(', ')}>
                also {c.sources.map(rssOutletNameBlock).join(', ')}
              </span>
            </li>
          ))}
        </ul>
      )}
      {digest.note && <p className="mt-2 leading-relaxed text-foreground/80">{digest.note}</p>}
    </div>
  )
}

/**
 * A theme's digest as a row of the list, read last in its theme like one more
 * article: what the other sources had, opened beside the list in full.
 */
function ThemeDigestRowBlock({ entry, active, onOpen, onKeyDown }: { entry: RssThemeDigestEntryBlock; active: boolean; onOpen: (entry: RssThemeDigestEntryBlock) => void; onKeyDown?: (event: KeyboardEvent<HTMLButtonElement>) => void }) {
  const { digest } = entry
  if (!digest.note && digest.cited.length === 0) return null
  const lead = digest.note ?? `Also covered: ${digest.cited.map(c => `${c.topic} (${c.sources.map(rssOutletNameBlock).join(', ')})`).join('; ')}`
  return (
    <button
      type="button"
      onClick={() => onOpen(entry)}
      onKeyDown={onKeyDown}
      className={cn(
        'flex w-full items-start gap-2 border-b border-border/40 px-3 py-3 text-left text-xs outline-none',
        active ? 'border-[var(--ltm-explorer-selected-color,#c73773)] bg-[var(--ltm-explorer-selected-color,#c73773)] text-white' : 'hover:bg-muted/40',
      )}
    >
      <Layers className={cn('mt-0.5 h-3.5 w-3.5 shrink-0', active ? 'text-white/80' : 'text-tone-violet-vivid')} />
      <div className="min-w-0 flex-1">
        <div className="font-medium leading-snug">From other sources</div>
        <div className={cn('mt-0.5 line-clamp-3 text-caption leading-snug', active ? 'text-white/85' : 'text-muted-foreground')}>{lead}</div>
        <div className={cn('mt-1 truncate text-micro leading-none', active ? 'text-white/60' : 'text-muted-foreground/70')} title={digest.sources.map(rssOutletNameBlock).join(', ')}>
          {digest.sources.length} {digest.sources.length === 1 ? 'outlet' : 'outlets'} · {digest.sources.map(rssOutletNameBlock).join(', ')}
        </div>
      </div>
    </button>
  )
}
