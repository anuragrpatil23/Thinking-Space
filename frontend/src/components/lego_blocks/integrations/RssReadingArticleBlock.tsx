// F9's Feed on the desktop, the reading side: the bar over an open story, and
// its head (title, source and time, the AI's points). RssArticleViewBlock
// holds the state and the keys, and draws the article or the page under them.

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BookOpen, Bookmark, Check, ChevronLeft, ChevronRight, FolderInput, Globe, Star, Tag, X } from 'lucide-react'
import RssItemAnnotationMarksBlock from '@/components/lego_blocks/units/RssItemAnnotationMarksBlock'
import { FOCUS_RING_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { articleSummaryPointsBlock } from '@/services/lego_blocks/units/intelligence/contracts/articleSummaryContractBlock'
import { rssTimeTextBlock } from '@/services/lego_blocks/units/rssDateTextBlock'
import type { RssArticleNavStateBlock, RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { hasTagBlock, tagColorClassBlock, tagColorStyleBlock, tagLookupKeyBlock } from '@/services/lego_blocks/units/tagBlock'
import { cn } from '@/lib/utils'

const ICON_CLASS = 'h-7 min-h-0 w-7 min-w-0 shrink-0'

export function RssReadingArticleBarBlock({ keep, important, tags, presetTags, nav, reader, pageControlsRef, onToggleKeep, onToggleImportant, onToggleTag, onMove, onClose }: {
  keep: boolean
  important: boolean
  tags: string[]
  presetTags: string[]
  nav?: RssArticleNavStateBlock | null
  /** Null where this story has no reader view */
  reader: { on: boolean; toggle: () => void } | null
  /** Where the open web page puts its own buttons (UrlDocumentBlock) */
  pageControlsRef: (host: HTMLElement | null) => void
  onToggleKeep: () => void
  onToggleImportant: () => void
  onToggleTag: (tag: string) => void
  onMove: () => void
  onClose: () => void
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  useEffect(() => {
    if (!menuOpen) return
    // Before the reader's own Escape, which closes the story
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      event.preventDefault()
      setMenuOpen(false)
    }
    window.addEventListener('keydown', escape, true)
    return () => window.removeEventListener('keydown', escape, true)
  }, [menuOpen])
  return (
    <div className="flex min-h-10 shrink-0 flex-wrap items-center gap-x-0.5 gap-y-1 border-b border-border py-1 pl-5 pr-3">
      <IconButtonBlock className={cn(ICON_CLASS, keep && 'text-warning-vivid hover:text-warning-vivid [&_svg]:fill-warning-vivid')} icon={Bookmark} active={keep} label={keep ? 'Kept, click to unkeep' : 'Keep forever'} onClick={onToggleKeep} />
      <IconButtonBlock className={cn(ICON_CLASS, important && 'text-tone-rose-vivid hover:text-tone-rose-vivid [&_svg]:fill-tone-rose-vivid')} icon={Star} active={important} label={important ? 'Important, click to unmark' : 'Mark as important'} onClick={onToggleImportant} />
      {presetTags.length > 0 && (
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setMenuOpen(open => !open)}
            aria-expanded={menuOpen}
            aria-haspopup="true"
            className={cn('inline-flex h-7 items-center gap-1.5 rounded-lg px-2 text-body text-muted-foreground transition-colors hover:bg-muted hover:text-foreground', menuOpen && 'bg-muted text-foreground', FOCUS_RING_CLASS_BLOCK)}
          >
            <Tag className="h-4 w-4" /> Tag
          </button>
          {menuOpen && (
            <>
              <button type="button" aria-label="Close tags" tabIndex={-1} className="fixed inset-0 z-40 cursor-default" onClick={() => setMenuOpen(false)} />
              <div className="ltm-popover absolute left-0 top-full z-50 mt-1 max-h-72 w-52 overflow-y-auto rounded-lg p-1">
                {presetTags.map(tag => {
                  const on = hasTagBlock(tags, tag)
                  return (
                    <button
                      key={tag}
                      type="button"
                      aria-pressed={on}
                      onClick={() => onToggleTag(tag)}
                      className={cn('flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-body hover:bg-muted', FOCUS_RING_CLASS_BLOCK)}
                    >
                      <span className="flex h-3.5 w-3.5 items-center justify-center">{on && <Check className="h-3.5 w-3.5" />}</span>
                      {tag}
                    </button>
                  )
                })}
              </div>
            </>
          )}
        </div>
      )}
      <div className="ml-auto flex items-center gap-0.5">
      <span ref={pageControlsRef} className="flex items-center gap-0.5" />
      {nav && (
        <>
          <IconButtonBlock className={ICON_CLASS} icon={ChevronLeft} label="Previous article (← / K / P)" disabled={!nav.hasPrev} onClick={nav.goPrev} />
          <span className="min-w-11 select-none text-center text-label tabular-nums text-muted-foreground">{nav.position}/{nav.total}</span>
          <IconButtonBlock className={ICON_CLASS} icon={ChevronRight} label="Next article (→ / J / N)" disabled={!nav.hasNext} onClick={nav.goNext} />
          <span aria-hidden className="mx-1.5 h-4 w-px shrink-0 bg-border" />
        </>
      )}
      {reader && <IconButtonBlock className={ICON_CLASS} icon={reader.on ? Globe : BookOpen} label={reader.on ? 'Show the page itself (R)' : 'Reader view: the article as clean text (R)'} onClick={reader.toggle} />}
      <IconButtonBlock className={ICON_CLASS} icon={FolderInput} label="Move to vault folder" onClick={onMove} />
      <IconButtonBlock className={ICON_CLASS} icon={X} label="Close (Esc)" onClick={onClose} />
      </div>
    </div>
  )
}

/** Kept low, so the page under it starts high. Never more than 58% of the height: a long list of points scrolls in its own
 *  part, and the notes stay in view under it. */
export function RssReadingArticleHeadBlock({ item, sourceLabel, tags, tagColors, onToggleTag, pointsOpen, onTogglePoints, below }: {
  item: RssFeedItemBlock
  sourceLabel?: string
  tags: string[]
  tagColors: Record<string, string>
  onToggleTag: (tag: string) => void
  pointsOpen: boolean
  onTogglePoints: () => void
  /** The reading notes */
  below?: ReactNode
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  useEffect(() => { scrollRef.current?.scrollTo({ top: 0 }) }, [item.id])
  const points = item.aiSummary ? articleSummaryPointsBlock(item.aiSummary.text).map(point => point.replace(/^[-•]\s+/, '')) : []
  const shown = pointsOpen ? points : points.slice(0, 1)
  return (
    <div className="flex max-h-[58%] shrink-0 flex-col border-b border-border">
      <div ref={scrollRef} className="min-h-0 overflow-y-auto px-7 pb-3 pt-2.5 [&>*]:max-w-[720px] [mask-image:linear-gradient(to_bottom,black_calc(100%-12px),transparent)]">
        {/* As wide as the page: a title that wraps pushes the story down */}
        <h2 className="!max-w-none text-pretty text-heading font-bold leading-snug tracking-tight">{item.title || '(Untitled)'}</h2>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-body text-muted-foreground">
          <span className="tabular-nums">{[sourceLabel, item.pubDate && rssTimeTextBlock(item.pubDate)].filter(Boolean).join(', ')}</span>
          {tags.map(tag => (
            <span
              key={tag}
              className={cn('inline-flex items-center gap-1 rounded-full border py-px pl-2 pr-1 text-caption font-medium', tagColorClassBlock(tag, 'solid'))}
              style={tagColorStyleBlock(tag, 'solid', tagColors[tagLookupKeyBlock(tag)])}
            >
              {tag}
              <button type="button" onClick={() => onToggleTag(tag)} aria-label={`Remove ${tag}`} title={`Remove ${tag}`} className={cn('rounded-full p-0.5 hover:bg-foreground/10', FOCUS_RING_CLASS_BLOCK)}>
                <X className="h-2.5 w-2.5" />
              </button>
            </span>
          ))}
          <RssItemAnnotationMarksBlock itemId={item.id} />
        </div>
        {points.length > 0 && (
          <>
            <div className="mt-2 flex h-7 items-center gap-2 text-body text-muted-foreground">
              <span className="shrink-0 rounded bg-tone-violet-vivid/15 px-1.5 py-0.5 text-micro font-bold text-tone-violet-strong" title={`Summary by ${item.aiSummary?.model || 'AI'}`}>AI read</span>
              <span className="min-w-0 flex-1 truncate tabular-nums">{points.length} {points.length === 1 ? 'point' : 'points'}</span>
              {points.length > 1 && (
                <button
                  type="button"
                  // A click leaves the focus with the article
                  onMouseDown={event => event.preventDefault()}
                  onClick={onTogglePoints}
                  aria-expanded={pointsOpen}
                  title={pointsOpen ? 'Hide the points (A)' : `Show all ${points.length} points (A)`}
                  className={cn('inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-2 font-medium text-tone-violet hover:bg-muted', FOCUS_RING_CLASS_BLOCK)}
                >
                  {pointsOpen ? 'Hide' : `+${points.length - 1} more`}
                  <kbd className="font-sans font-normal text-muted-foreground">A</kbd>
                </button>
              )}
            </div>
            <ul className="mt-1 list-disc space-y-1.5 pl-[18px] text-title font-normal leading-normal text-foreground/90 marker:text-tone-violet-vivid">
              {shown.map(point => <li key={point}>{point}</li>)}
            </ul>
          </>
        )}
      </div>
      {below && <div className="max-h-[45%] shrink-0 overflow-y-auto border-t border-border [&>*]:border-b-0 [&>*]:px-7">{below}</div>}
    </div>
  )
}
