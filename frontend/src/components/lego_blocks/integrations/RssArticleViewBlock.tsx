import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { useCallback, useEffect, useRef, useState } from 'react'
import { articleSummaryPointsBlock } from '@/services/lego_blocks/units/intelligence/contracts/articleSummaryContractBlock'
import { BookOpen, Bookmark, Check, ChevronLeft, ChevronRight, FolderInput, Globe, Star, Tag, X } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { loadReaderViewOrch, readerViewAvailableOrch } from '@/services/orchestrators/rssReaderViewOrch'
import { rssLinkPaywalledBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { rssItemHasFeedTextBlock, rssTextParagraphsBlock } from '@/services/lego_blocks/units/rssFeedTextBlock'
import { forgetSiteCheckBlock, rememberSiteCheckBlock, siteAsksForCheckBlock } from '@/services/lego_blocks/units/siteCheckMemoryBlock'
import RssSiteCheckLineBlock from './RssSiteCheckLineBlock'
import { useLiveRssItemBlock } from '@/components/lego_blocks/hooks/shared/useRssFeedsBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import {
  markRssItemViewedOrch,
  moveRssArticleToVaultOrch,
  updateRssItemMetaOrch,
} from '@/services/orchestrators/rssFeedOrch'
import {
  hasTagBlock,
  tagColorClassBlock,
  tagColorStyleBlock,
  tagLookupKeyBlock,
} from '@/services/lego_blocks/units/tagBlock'
import type {
  RssArticleNavStateBlock,
  RssFeedItemBlock,
} from '@/services/lego_blocks/units/rssFeedBlock'
import CascadingFolderPicker, {
  type CascadingFolderPickerChange,
} from './CascadingFolderPickerBlock'
import UrlDocumentBlock, { type UrlDocumentScrollerBlock } from './UrlDocumentBlock'
import { RssReadingArticleBarBlock, RssReadingArticleHeadBlock } from './RssReadingArticleBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import { cn } from '@/lib/utils'
import RssItemAnnotationMarksBlock from '@/components/lego_blocks/units/RssItemAnnotationMarksBlock'

const MOVE_RECENTS_KEY = 'ltm-rss-move-to-vault-recents'

/** One arrow press ≈ three mouse-wheel notches; a page key ≈ most of a screen. */
const SCROLL_STEP_PX = 120
const SCROLL_PAGE_PX = 640

/** How long an article has to stay open before we call it read. Arrow keys open
 *  articles as you move through the list, so merely being opened means nothing —
 *  only scrolling it or lingering on it does. */
const DWELL_TO_MARK_READ_MS = 5000


/** Whether the AI's points start open in the reader (this device). */
const AI_POINTS_OPEN_KEY = 'ltm-reader-ai-points-open'

interface RssArticleViewBlockProps {
  item: RssFeedItemBlock
  onClose: () => void
  onItemUpdate: (updated: RssFeedItemBlock) => void
  onMoved: (newPath: string) => void
  presetTags?: string[]
  tagColors?: Record<string, string>
  className?: string
  suspended?: boolean
  hideUrlBar?: boolean
  /** Walks the same queue the feed panel is showing, so the reader can move to
   *  the next article without bouncing back to the list. */
  nav?: RssArticleNavStateBlock | null
  /** 'native': F9's look. The preset tags fold into one Tag menu, and a
   *  cached article reads like a publication (source line, serif text).
   *  'reading': the same on the desktop, led by the title and the AI's points
   *  (RssReadingArticleBlock). */
  appearance?: 'default' | 'native' | 'reading'
  /** The source's name, shown above a cached article's title (native). */
  sourceLabel?: string
  /** Shown under the AI's points (the F9 Feed puts its reading notes here) */
  belowSummary?: React.ReactNode
}

export default function RssArticleViewBlock({
  item: openedItem,
  onClose,
  onItemUpdate,
  onMoved,
  presetTags = [],
  tagColors = {},
  className,
  suspended,
  hideUrlBar,
  nav,
  appearance = 'default',
  sourceLabel,
  belowSummary,
}: RssArticleViewBlockProps) {
  const item = useLiveRssItemBlock(openedItem)
  const native = appearance !== 'default'
  const reading = appearance === 'reading'
  // Native: the site opens by default (it has the pictures); R or the book
  // button switches to the reader view, clean text pulled from the page on
  // first use. Articles whose text came from the library or a feed behind a
  // paywall open in the reader view, since their site would only show the wall.
  const [readerOn, setReaderOn] = useState(() => native && Boolean(item.textInCache) && (!item.link || rssLinkPaywalledBlock(item.link)))
  // The site answers with a "verify you are human" check that does not finish in
  // here: the story is shown as text instead, at once for the site's next ones.
  const [checkText, setCheckText] = useState(() => siteAsksForCheckBlock(item.link))
  // Text that came with the feed is read as it is, and never marked `textInCache`
  // (that mark is for a page's whole article, kept by the reader view or a tool).
  const hasText = Boolean(item.textInCache) || rssItemHasFeedTextBlock(item)
  const readerPossible = hasText || readerViewAvailableOrch(item)
  const [preparingReader, setPreparingReader] = useState(false)
  const [readerNote, setReaderNote] = useState<string | null>(null)
  useEffect(() => {
    if (!((native && readerOn) || checkText) || hasText) {
      setPreparingReader(false)
      return
    }
    if (!readerViewAvailableOrch(item)) {
      if (checkText) return // the feed's teaser stands, with the line above it
      setReaderOn(false)
      setReaderNote('No reader view for this page.')
      return
    }
    let cancelled = false
    setPreparingReader(true)
    setReaderNote(null)
    void loadReaderViewOrch(item).then((withText) => {
      if (cancelled) return
      setPreparingReader(false)
      if (withText) onItemUpdate?.(withText)
      else if (!checkText) {
        setReaderOn(false)
        setReaderNote('No reader view for this page.')
      }
    })
    return () => { cancelled = true }
    // One attempt per switch; a change of the article's text is what ends it
  }, [item.id, native, readerOn, checkText]) // eslint-disable-line react-hooks/exhaustive-deps
  // Known while drawing, so the teaser never flashes before the page's text is asked for
  const preparing = preparingReader || (checkText && !hasText && readerViewAvailableOrch(item))
  const textShown = checkText || (native ? readerOn && hasText : Boolean(item.textInCache))
  const readerActive = readerOn || checkText
  const showPage = useCallback(() => {
    setReaderNote(null)
    setCheckText(false)
    setReaderOn(false)
  }, [])
  const toggleReader = useCallback(() => {
    if (readerActive) return showPage()
    setReaderNote(null)
    setReaderOn(true)
  }, [readerActive, showPage])
  const onCheckUnfinished = useCallback(() => {
    rememberSiteCheckBlock(item.link)
    setCheckText(true)
  }, [item.link])
  const onPageLoaded = useCallback(() => { forgetSiteCheckBlock(item.link) }, [item.link])
  const [tagMenuOpen, setTagMenuOpen] = useState(false)
  const tagButtonRef = useRef<HTMLButtonElement | null>(null)
  // Reading: the page's buttons are drawn in the bar over the story, not in a bar of their own
  const [pageControlsHost, setPageControlsHost] = useState<HTMLElement | null>(null)
  const { layout } = useUILayoutBlock()
  const isIos = layout.surface === 'capacitor-ios'
  const [tags, setTags] = useState<string[]>(item.tags ?? [])
  // The AI's points: one line until opened; the choice is remembered on this device
  const [aiOpen, setAiOpen] = useState<boolean>(() => {
    try { return localStorage.getItem(AI_POINTS_OPEN_KEY) === '1' } catch { return false }
  })
  const toggleAiOpen = useCallback(() => {
    setAiOpen((open) => {
      try { localStorage.setItem(AI_POINTS_OPEN_KEY, open ? '0' : '1') } catch { /* a convenience only */ }
      return !open
    })
  }, [])
  const [keep, setKeep] = useState(item.keep ?? false)
  const [important, setImportant] = useState(item.important ?? false)

  // Move-to-vault state
  const [showMoveDialog, setShowMoveDialog] = useState(false)
  const [moveDestPath, setMoveDestPath] = useState('')
  const [moving, setMoving] = useState(false)
  const [moveError, setMoveError] = useState<string | null>(null)

  // The view stays mounted from article to article (its in-app browser just
  // navigates, rather than a new one being created each time), so per-article
  // state resets here when the article changes — during render, before any
  // effect reads it.
  const [shownItemId, setShownItemId] = useState(item.id)
  if (shownItemId !== item.id) {
    setShownItemId(item.id)
    setTags(item.tags ?? [])
    setKeep(item.keep ?? false)
    setImportant(item.important ?? false)
    setTagMenuOpen(false)
    setShowMoveDialog(false)
    setMoveError(null)
    setReaderOn(native && Boolean(item.textInCache) && (!item.link || rssLinkPaywalledBlock(item.link)))
    setCheckText(siteAsksForCheckBlock(item.link))
    setPreparingReader(false)
    setReaderNote(null)
  }

  // Scrolls the embedded article from the host document. Only Electron populates
  // this (see UrlDocumentBlock) — elsewhere the guest page is unscriptable and
  // ↑/↓ fall back to being ignored here.
  const articleScrollerRef = useRef<UrlDocumentScrollerBlock | null>(null)

  // Read state is earned, not granted on open. Keyed by id so stepping to the
  // next article re-arms it, and so a re-render can't double-fire the write.
  const markedReadIdRef = useRef<string | null>(null)
  const markViewed = useCallback(() => {
    if (item.read || markedReadIdRef.current === item.id) return
    markedReadIdRef.current = item.id
    const viewedAt = new Date().toISOString()
    void markRssItemViewedOrch(item.id)
    onItemUpdate({ ...item, tags, keep, important, read: true, viewedAt })
  }, [item, tags, keep, important, onItemUpdate])

  // Dwelling on an article counts as reading it. This is the only signal that
  // works for mouse readers too: scrolling happens inside the webview, where the
  // host document can't observe it.
  useEffect(() => {
    if (item.read) return
    const timer = setTimeout(markViewed, DWELL_TO_MARK_READ_MS)
    return () => { clearTimeout(timer) }
  }, [item.id, item.read, markViewed])

  // Once an article is open the keyboard goes modal: ←/→ walk the queue, ↑/↓
  // scroll the article body, Escape closes. That combination is what makes the
  // reader mouse-free — the user never has to click into the page to scroll it,
  // which matters because key events inside the article webview never reach this
  // document. j/n and k/p stay as aliases for next/prev.
  useEffect(() => {
    if (showMoveDialog) return
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target?.isContentEditable) return
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return

      const scrollBy = (deltaPx: number) => {
        const scroller = articleScrollerRef.current
        if (!scroller) return
        event.preventDefault()
        scroller(deltaPx)
        // Scrolling is unambiguous engagement — no need to wait out the dwell.
        markViewed()
      }

      switch (event.key) {
        case 'ArrowDown': return scrollBy(SCROLL_STEP_PX)
        case 'ArrowUp': return scrollBy(-SCROLL_STEP_PX)
        case 'PageDown': return scrollBy(SCROLL_PAGE_PX)
        case 'PageUp': return scrollBy(-SCROLL_PAGE_PX)
        case 'Escape':
          event.preventDefault()
          onClose()
          return
      }
      if ((event.key === 'a' || event.key === 'A') && item.aiSummary) {
        event.preventDefault()
        toggleAiOpen()
        return
      }
      if (native && (event.key === 'r' || event.key === 'R') && (readerPossible || checkText)) {
        event.preventDefault()
        toggleReader()
        return
      }

      const key = event.key === 'ArrowRight' || event.key === 'ArrowLeft'
        ? event.key
        : event.key.toLowerCase()
      if (!nav) return
      if (key === 'ArrowRight' || key === 'j' || key === 'n') {
        if (!nav.hasNext) return
        event.preventDefault()
        nav.goNext()
      } else if (key === 'ArrowLeft' || key === 'k' || key === 'p') {
        if (!nav.hasPrev) return
        event.preventDefault()
        nav.goPrev()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => { window.removeEventListener('keydown', onKeyDown) }
  }, [nav, showMoveDialog, onClose, markViewed, native, item, readerPossible, checkText, toggleReader, toggleAiOpen])

  const applyMeta = useCallback((
    nextTags: string[],
    nextKeep: boolean,
    nextImportant: boolean,
  ) => {
    void updateRssItemMetaOrch(item, { tags: nextTags, keep: nextKeep, important: nextImportant })
    onItemUpdate({ ...item, tags: nextTags, keep: nextKeep, important: nextImportant })
  }, [item, onItemUpdate])

  const toggleKeep = useCallback(() => {
    const next = !keep
    setKeep(next)
    applyMeta(tags, next, important)
  }, [keep, tags, important, applyMeta])

  const toggleImportant = useCallback(() => {
    const next = !important
    setImportant(next)
    applyMeta(tags, keep, next)
  }, [important, tags, keep, applyMeta])

  const toggleTag = useCallback((tag: string) => {
    const has = hasTagBlock(tags, tag)
    const next = has ? tags.filter(t => t !== tag) : [...tags, tag]
    setTags(next)
    applyMeta(next, keep, important)
  }, [tags, keep, important, applyMeta])

  const handleMoveConfirm = useCallback(async () => {
    if (!moveDestPath) return
    setMoving(true)
    setMoveError(null)
    try {
      const newPath = await moveRssArticleToVaultOrch(
        { ...item, tags, keep, important },
        moveDestPath,
      )
      setShowMoveDialog(false)
      onMoved(newPath)
    } catch (err) {
      setMoveError(err instanceof Error ? err.message : 'Move failed')
    } finally {
      setMoving(false)
    }
  }, [item, tags, keep, important, moveDestPath, onMoved])

  const hasAnything = keep || important || tags.length > 0

  return (
    <div className={cn('relative flex h-full min-h-0 flex-col', className)}>
      {/* Meta bar — hidden together with the URL bar when header is toggled off */}
      {reading && (
        <RssReadingArticleBarBlock
          keep={keep}
          important={important}
          tags={tags}
          presetTags={presetTags}
          nav={nav}
          reader={readerPossible || checkText ? { on: readerActive, toggle: toggleReader } : null}
          onToggleKeep={toggleKeep}
          onToggleImportant={toggleImportant}
          onToggleTag={toggleTag}
          pageControlsRef={setPageControlsHost}
          textUrl={textShown || preparing ? item.link || null : null}
          onMove={() => { setShowMoveDialog(true); setMoveError(null) }}
          onClose={onClose}
        />
      )}
      {reading && (
        <RssReadingArticleHeadBlock
          item={item}
          sourceLabel={sourceLabel}
          tags={tags}
          tagColors={tagColors}
          onToggleTag={toggleTag}
          pointsOpen={aiOpen}
          onTogglePoints={toggleAiOpen}
          pageShown={!textShown && !preparing}
          below={belowSummary}
        />
      )}
      {!reading && !hideUrlBar && <div
        className={cn(
          'flex shrink-0 flex-wrap items-center gap-1.5 border-b border-border/40 px-3 py-1.5',
          hasAnything ? 'bg-muted/20' : 'bg-muted/10',
        )}
      >
        {/* Keep */}
        <button
          type="button"
          onClick={toggleKeep}
          title={keep ? 'Kept — click to unkeep' : 'Keep forever'}
          className={cn(
            'shrink-0 rounded p-0.5 transition-colors',
            keep ? 'text-warning-vivid hover:text-warning-strong' : 'text-muted-foreground/50 hover:text-muted-foreground',
          )}
        >
          <Bookmark className={cn('h-3.5 w-3.5', keep && 'fill-warning-vivid')} />
        </button>

        {/* Important */}
        <button
          type="button"
          onClick={toggleImportant}
          title={important ? 'Important — click to unmark' : 'Mark as important'}
          className={cn(
            'shrink-0 rounded p-0.5 transition-colors',
            important ? 'text-destructive hover:text-tone-rose-vivid' : 'text-muted-foreground/50 hover:text-muted-foreground',
          )}
        >
          <Star className={cn('h-3.5 w-3.5', important && 'fill-tone-rose-vivid')} />
        </button>

        {(tags.length > 0 || keep || important || presetTags.length > 0) && (
          <div className="h-4 w-px shrink-0 bg-border/50" />
        )}

        {/* Native: one Tag menu instead of a row of chips; applied tags sit beside it */}
        {native && presetTags.length > 0 && (
          <div className="relative shrink-0">
            <button
              ref={tagButtonRef}
              type="button"
              onClick={() => setTagMenuOpen(v => !v)}
              aria-expanded={tagMenuOpen}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-label text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Tag className="h-3.5 w-3.5" /> Tag
            </button>
            {tagMenuOpen && (
              <PopoverBlock anchor={tagButtonRef} onClose={() => setTagMenuOpen(false)} label="Tags" width="13rem" className="rounded-lg p-1">
                  {presetTags.map(tag => {
                    const selected = hasTagBlock(tags, tag)
                    return (
                      <button
                        key={`menu-${tag}`}
                        type="button"
                        onClick={() => toggleTag(tag)}
                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-label hover:bg-muted"
                      >
                        <span className="flex h-3.5 w-3.5 items-center justify-center">{selected && <Check className="h-3.5 w-3.5" />}</span>
                        {tag}
                      </button>
                    )
                  })}
              </PopoverBlock>
            )}
          </div>
        )}
        {native && tags.filter(t => presetTags.some(p => p.toLowerCase() === t.toLowerCase())).map(tag => (
          <span key={`applied-${tag}`} className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-caption text-muted-foreground">{tag}</span>
        ))}

        {/* Preset tag chips — toggle on/off */}
        {!native && presetTags.map(tag => {
          const selected = hasTagBlock(tags, tag)
          return (
            <button
              key={`preset-${tag}`}
              type="button"
              onClick={() => toggleTag(tag)}
              title={selected ? `Remove ${tag}` : `Add ${tag}`}
              className={cn(
                'inline-flex items-center rounded-full border px-2 py-0.5 text-micro font-medium transition-colors',
                tagColorClassBlock(tag, selected ? 'selected' : 'unselected'),
              )}
              style={tagColorStyleBlock(tag, selected ? 'selected' : 'unselected', tagColors[tagLookupKeyBlock(tag)])}
            >
              {tag}
            </button>
          )
        })}

        {/* Show any tags not in presets (legacy free-form) as removable chips */}
        {tags.filter(t => !presetTags.some(p => p.toLowerCase() === t.toLowerCase())).map(tag => (
          <span
            key={`extra-${tag}`}
            className={cn(
              'inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-micro font-medium',
              tagColorClassBlock(tag, 'solid'),
            )}
            style={tagColorStyleBlock(tag, 'solid', tagColors[tagLookupKeyBlock(tag)])}
          >
            {tag}
            <button
              type="button"
              onClick={() => toggleTag(tag)}
              className="ml-0.5 rounded-full opacity-60 hover:opacity-100"
            >
              <X className="h-2.5 w-2.5" />
            </button>
          </span>
        ))}

        <RssItemAnnotationMarksBlock itemId={item.id} />

        {/* Spacer */}
        <div className="flex-1" />

        {/* Next/prev through the feed panel's current queue */}
        {nav && (
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={nav.goPrev}
              disabled={!nav.hasPrev}
              title="Previous article (← / k / p)"
              className="rounded p-0.5 text-muted-foreground/70 hover:text-foreground disabled:opacity-25 disabled:hover:text-muted-foreground/70"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="select-none px-0.5 text-micro tabular-nums text-muted-foreground/70">
              {nav.position}/{nav.total}
            </span>
            <button
              type="button"
              onClick={nav.goNext}
              disabled={!nav.hasNext}
              title="Next article (→ / j / n)"
              className="rounded p-0.5 text-muted-foreground/70 hover:text-foreground disabled:opacity-25 disabled:hover:text-muted-foreground/70"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <div className="mx-1 h-4 w-px bg-border/50" />
          </div>
        )}

        {/* Reader view ↔ the site itself */}
        {native && (readerPossible || checkText) && (
          <button
            type="button"
            onClick={toggleReader}
            title={readerActive ? 'Show the page itself (R)' : 'Reader view: the article as clean text (R)'}
            className={cn('mr-1 shrink-0 rounded p-0.5 hover:text-muted-foreground', readerActive ? 'text-foreground' : 'text-muted-foreground/60')}
          >
            {readerActive ? <Globe className="h-3.5 w-3.5" /> : <BookOpen className="h-3.5 w-3.5" />}
          </button>
        )}

        {/* Move to vault */}
        <button
          type="button"
          onClick={() => { setShowMoveDialog(true); setMoveError(null) }}
          title="Move to vault folder"
          className="shrink-0 rounded p-0.5 text-muted-foreground/50 hover:text-muted-foreground"
        >
          <FolderInput className="h-3.5 w-3.5" />
        </button>
      </div>}

      {/* The AI's summary, when it has read the article: the same record either reader leaves.
           One line until opened (A, or the toggle), so the article keeps the room. */}
      {!reading && item.aiSummary && (() => {
        const points = articleSummaryPointsBlock(item.aiSummary.text)
        const more = points.length > 1
        return (
          <div className="shrink-0 border-b border-border/50 bg-tone-violet-vivid/5 px-4 py-2 text-body leading-snug text-foreground/80">
            <div className={cn('flex gap-2', aiOpen && more ? 'items-start' : 'items-center')}>
              <span className="shrink-0 rounded bg-tone-violet-vivid/15 px-1 py-px text-nano font-semibold text-tone-violet" title={`Summary by ${item.aiSummary.model || 'AI'}`}>AI read</span>
              {!(aiOpen && more) && <span className={cn('min-w-0 flex-1', !aiOpen && 'truncate')}>{points[0]}</span>}
              {aiOpen && more && <span className="min-w-0 flex-1 text-muted-foreground">{points.length} points</span>}
              {more && (
                <button
                  type="button"
                  // A click leaves the focus with the article (no outline on the toggle)
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={toggleAiOpen}
                  title={aiOpen ? 'Hide the points (A)' : `Show all ${points.length} points (A)`}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded px-1.5 py-0.5 text-caption leading-none text-tone-violet outline-none hover:bg-tone-violet-vivid/15 focus-visible:ring-1 focus-visible:ring-tone-violet-vivid"
                >
                  <span>{aiOpen ? 'Hide' : `+${points.length - 1} more`}</span>
                  <kbd className="inline-flex h-4 min-w-4 items-center justify-center rounded border border-tone-violet-vivid/30 px-1 font-sans text-micro leading-none">A</kbd>
                </button>
              )}
            </div>
            {aiOpen && more && (
              <ul key={item.id} className="mt-1.5 max-h-[30vh] list-disc space-y-1 overflow-y-auto pl-4 marker:text-tone-violet-vivid">
                {points.map(point => <li key={point}>{point}</li>)}
              </ul>
            )}
          </div>
        )
      })()}

      {!reading && belowSummary}

      {/* The Feed's reading side has the ways to the page in its bar, so there a whole story needs no word about it */}
      {checkText && !preparing && !(reading && hasText) && (
        <RssSiteCheckLineBlock link={item.link} short={!hasText} onTryPage={showPage} />
      )}

      {/* URL content — wrapped so h-full inside UrlDocumentBlock resolves to the
           flex-allocated space, not the full container (fixes iOS WKWebView overlap) */}
      <div className="relative min-h-0 flex-1">
        {readerNote && (
          <div className="absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded-full bg-ink/85 px-3 py-1 text-caption text-white shadow">{readerNote}</div>
        )}
        {textShown && !preparing ? (
          // Made anew for each story, so it opens at its top and not where the last one was left
          <CachedArticleTextBlock key={item.id} item={item} native={native} titled={!reading} sourceLabel={sourceLabel} scrollerRef={articleScrollerRef} />
        ) : preparing ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-body text-muted-foreground">
            <APP_ICONS.loading className="h-4 w-4 animate-spin" />
            Preparing the reader view…
            <button type="button" onClick={showPage} className="text-label text-link hover:text-info-strong">Show the page instead</button>
          </div>
        ) : (
        <UrlDocumentBlock
          url={item.link}
          onClose={onClose}
          showCloseButton={!isIos}
          hideHeader={hideUrlBar}
          roomy={reading}
          controlsHost={reading ? pageControlsHost : undefined}
          suspended={suspended}
          scrollerRef={articleScrollerRef}
          onCheckUnfinished={onCheckUnfinished}
          onPageLoaded={onPageLoaded}
          className="absolute inset-0"
        />
        )}
      </div>

      {/* Move-to-vault overlay */}
      {showMoveDialog && (
        <div className="absolute inset-0 z-50 flex flex-col bg-background">
          {/* Dialog header */}
          <div className="flex shrink-0 items-center gap-2 border-b border-border/50 px-4 py-3">
            <FolderInput className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">
              Move to Vault Folder
            </span>
            <button
              type="button"
              onClick={() => setShowMoveDialog(false)}
              className="shrink-0 rounded-md p-1.5 text-muted-foreground hover:bg-muted/80 hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Article preview */}
          <div className="shrink-0 border-b border-border/30 bg-muted/30 px-4 py-2">
            <div className="truncate text-xs font-medium">{item.title || '(Untitled)'}</div>
            <div className="truncate text-caption text-muted-foreground">{item.link}</div>
          </div>

          {/* Picker */}
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
            <CascadingFolderPicker
              onChange={(change: CascadingFolderPickerChange) => {
                setMoveDestPath(change.destinationPath)
                setMoveError(null)
              }}
              storageKey={MOVE_RECENTS_KEY}
              previewLabel="Article will be saved to"
              maxRecents={8}
            />
          </div>

          {/* Error */}
          {moveError && (
            <div className="shrink-0 px-4 py-2 text-xs text-destructive">{moveError}</div>
          )}

          {/* Actions */}
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-border/50 px-4 py-3">
            <button
              type="button"
              onClick={() => setShowMoveDialog(false)}
              className="rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted/80 hover:text-foreground"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleMoveConfirm()}
              disabled={!moveDestPath || moving}
              className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-40"
            >
              {moving && <APP_ICONS.loading className="h-3.5 w-3.5 animate-spin" />}
              {moving ? 'Moving…' : 'Move Here'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/** The article's own text from the cache, for feeds whose links need a login.
 *  Paragraphs are the blank-line-separated blocks the outside tool wrote. */
function CachedArticleTextBlock({ item, native = false, titled = true, sourceLabel, scrollerRef }: {
  item: RssFeedItemBlock
  native?: boolean
  /** Off where the title, source and time already stand above */
  titled?: boolean
  sourceLabel?: string
  /** ↑/↓ and Page Up/Down scroll this text, as they scroll a page */
  scrollerRef?: React.MutableRefObject<UrlDocumentScrollerBlock | null>
}) {
  const textScrollRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!scrollerRef) return
    scrollerRef.current = (deltaPx: number) => { textScrollRef.current?.scrollBy({ top: deltaPx, behavior: 'smooth' }) }
    return () => { scrollerRef.current = null }
  }, [scrollerRef])
  const paragraphs = rssTextParagraphsBlock(item.description)
  const when = item.pubDate ? new Date(item.pubDate).toLocaleDateString(appLocaleBlock(), { year: 'numeric', month: 'short', day: 'numeric' }) : null
  // Native: read like a publication — source and date in small caps above a
  // serif title, serif body, the original linked quietly at the end
  if (native) {
    return (
      <div ref={textScrollRef} className="absolute inset-0 overflow-y-auto">
        <article className={cn('pb-16', titled ? 'mx-auto max-w-[680px] px-6 pt-10' : 'max-w-[736px] px-7 pt-5')}>
          {titled && (
            <>
              <p className="text-label font-medium text-muted-foreground">
                {[sourceLabel, when].filter(Boolean).join(' · ')}
              </p>
              <h1 className="mb-7 mt-2 font-serif text-3xl leading-[1.15] tracking-[-0.01em] text-foreground">{item.title}</h1>
            </>
          )}
          <div className="space-y-5 font-serif text-section leading-[1.65] text-foreground/90">
            {paragraphs.map((p, i) => <p key={i}>{p}</p>)}
          </div>
          {item.link && (
            <a href={item.link} target="_blank" rel="noreferrer" className="mt-10 inline-block text-label text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
              Open the original ›
            </a>
          )}
        </article>
      </div>
    )
  }
  return (
    <div ref={textScrollRef} className="absolute inset-0 overflow-y-auto">
      <article className="mx-auto max-w-[680px] px-6 py-8">
        <h1 className="text-page font-semibold leading-tight text-foreground">{item.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-3 text-label text-muted-foreground">
          {when && <span>{when}</span>}
          {item.link && (
            <a href={item.link} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-foreground">
              Open the original
            </a>
          )}
        </div>
        <div className="mt-6 space-y-4 text-title leading-relaxed text-foreground">
          {paragraphs.map((p, i) => <p key={i}>{p}</p>)}
        </div>
      </article>
    </div>
  )
}
