import { useCallback, useRef, useState } from 'react'
import { useLiveRssItemBlock } from '@/components/lego_blocks/hooks/shared/useRssFeedsBlock'
import { useRssArticleKeysBlock } from '@/components/lego_blocks/hooks/shared/useRssArticleKeysBlock'
import { useRssArticleMarksBlock } from '@/components/lego_blocks/hooks/shared/useRssArticleMarksBlock'
import { useRssArticleReaderBlock } from '@/components/lego_blocks/hooks/shared/useRssArticleReaderBlock'
import { useRssMoveToVaultBlock } from '@/components/lego_blocks/hooks/shared/useRssMoveToVaultBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { articleSummaryPointsBlock } from '@/services/lego_blocks/units/intelligence/contracts/articleSummaryContractBlock'
import type { RssArticleNavStateBlock, RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import RssArticleTextBlock from './RssArticleTextBlock'
import RssArticleToolbarBlock from './RssArticleToolbarBlock'
import RssMoveToVaultBlock from './RssMoveToVaultBlock'
import { RssReadingArticleBarBlock, RssReadingArticleHeadBlock } from './RssReadingArticleBlock'
import RssSiteCheckLineBlock from './RssSiteCheckLineBlock'
import UrlDocumentBlock, { type UrlDocumentScrollerBlock, type UrlOpenPageBlock } from './UrlDocumentBlock'
import { cn } from '@/lib/utils'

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

/** An open article: the bar over it, the AI's points, and its text or its page. The view stays mounted
 *  from article to article, so its in-app browser navigates and is not made anew. */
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
  const reader = useRssArticleReaderBlock({ item, native, onItemUpdate })
  const marks = useRssArticleMarksBlock(item, onItemUpdate)
  const move = useRssMoveToVaultBlock(item.id, onMoved)
  // Reading: the page's buttons are drawn in the bar over the story, not in a bar of their own
  const [openPage, setOpenPage] = useState<UrlOpenPageBlock | null>(null)
  const { layout } = useUILayoutBlock()
  const isIos = layout.surface === 'capacitor-ios'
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

  // Scrolls the embedded article from the host document. Only Electron populates
  // this (see UrlDocumentBlock) — elsewhere the guest page is unscriptable and
  // ↑/↓ fall back to being ignored here.
  const articleScrollerRef = useRef<UrlDocumentScrollerBlock | null>(null)
  useRssArticleKeysBlock({
    paused: move.isOpen,
    scrollerRef: articleScrollerRef,
    nav,
    onClose,
    onScrolled: marks.markViewed,
    onTogglePoints: item.aiSummary ? toggleAiOpen : null,
    onToggleReader: native && reader.isPossible ? reader.toggle : null,
  })
  const readerSwitch = reader.isPossible ? { on: reader.isOn, toggle: reader.toggle } : null
  const isPageShown = !reader.isTextShown && !reader.isPreparing

  return (
    <div className={cn('relative flex h-full min-h-0 flex-col', className)}>
      {reading && (
        <RssReadingArticleBarBlock
          keep={marks.keep}
          important={marks.important}
          tags={marks.tags}
          presetTags={presetTags}
          nav={nav}
          reader={readerSwitch}
          onToggleKeep={marks.toggleKeep}
          onToggleImportant={marks.toggleImportant}
          onToggleTag={marks.toggleTag}
          page={isPageShown ? openPage : item.link ? { url: item.link } : null}
          onMove={move.open}
          onClose={onClose}
        />
      )}
      {reading && (
        <RssReadingArticleHeadBlock
          item={item}
          sourceLabel={sourceLabel}
          tags={marks.tags}
          tagColors={tagColors}
          onToggleTag={marks.toggleTag}
          pointsOpen={aiOpen}
          onTogglePoints={toggleAiOpen}
          pageShown={isPageShown}
          below={belowSummary}
        />
      )}
      {/* Hidden together with the URL bar when header is toggled off */}
      {!reading && !hideUrlBar && (
        <RssArticleToolbarBlock item={item} marks={marks} presetTags={presetTags} tagColors={tagColors} native={native} nav={nav} reader={native ? readerSwitch : null} onMove={move.open} />
      )}

      {!reading && item.aiSummary && <ArticlePoints itemId={item.id} summary={item.aiSummary} isOpen={aiOpen} onToggle={toggleAiOpen} />}

      {!reading && belowSummary}

      {/* The Feed's reading side has the ways to the page in its bar, so there a whole story needs no word about it */}
      {reader.isForCheck && !reader.isPreparing && !(reading && reader.hasText) && (
        <RssSiteCheckLineBlock link={item.link} short={!reader.hasText} onTryPage={reader.showPage} />
      )}

      {/* URL content — wrapped so h-full inside UrlDocumentBlock resolves to the
           flex-allocated space, not the full container (fixes iOS WKWebView overlap) */}
      <div className="relative min-h-0 flex-1">
        {reader.note && (
          <div className="absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded-control bg-ink/85 px-3 py-1 text-caption text-white shadow">{reader.note}</div>
        )}
        {reader.isPreparing ? (
          <StateLineBlock kind="waiting" className="absolute inset-0 justify-center" action={{ label: 'Show the page instead', onClick: reader.showPage }}>Preparing the reader view…</StateLineBlock>
        ) : reader.isTextShown ? (
          // Made anew for each story, so it opens at its top and not where the last one was left
          <RssArticleTextBlock key={item.id} item={item} native={native} titled={!reading} sourceLabel={sourceLabel} scrollerRef={articleScrollerRef} />
        ) : (
          <UrlDocumentBlock
            url={item.link}
            onClose={onClose}
            showCloseButton={!isIos}
            hideHeader={hideUrlBar}
            roomy={reading}
            onPage={reading ? setOpenPage : undefined}
            suspended={suspended}
            scrollerRef={articleScrollerRef}
            onCheckUnfinished={reader.onCheckUnfinished}
            onPageLoaded={reader.onPageLoaded}
            className="absolute inset-0"
          />
        )}
      </div>

      {move.isOpen && <RssMoveToVaultBlock item={item} move={move} onMove={() => { void move.move({ ...item, tags: marks.tags, keep: marks.keep, important: marks.important }) }} />}
    </div>
  )
}

/** The AI's summary, when it has read the article: the same record either reader leaves.
 *  One line until opened (A, or the toggle), so the article keeps the room. */
function ArticlePoints({ itemId, summary, isOpen, onToggle }: {
  itemId: string
  summary: NonNullable<RssFeedItemBlock['aiSummary']>
  isOpen: boolean
  onToggle: () => void
}) {
  const points = articleSummaryPointsBlock(summary.text)
  const more = points.length > 1
  return (
    <div className="shrink-0 border-b border-border/50 bg-tone-violet-vivid/5 px-4 py-2 text-body leading-snug text-foreground/80">
      <div className={cn('flex gap-2', isOpen && more ? 'items-start' : 'items-center')}>
        <span className="shrink-0 rounded bg-tone-violet-vivid/15 px-1 py-px text-micro font-semibold text-tone-violet" title={`Summary by ${summary.model || 'AI'}`}>AI read</span>
        {!(isOpen && more) && <span data-one-line={more || undefined} className={cn('min-w-0 flex-1', !isOpen && 'truncate')}>{points[0]}</span>}
        {isOpen && more && <span className="min-w-0 flex-1 text-muted-foreground">{points.length} points</span>}
        {more && (
          <Button
            type="button"
            // A click leaves the focus with the article (no outline on the toggle)
            onMouseDown={(event) => event.preventDefault()}
            onClick={onToggle}
            title={isOpen ? 'Hide the points (A)' : `Show all ${points.length} points (A)`}
            variant="outline" size="sm"
          >
            <span>{isOpen ? 'Hide' : `+${points.length - 1} more`}</span>
            <kbd className="inline-flex h-4 min-w-4 items-center justify-center rounded border border-tone-violet-vivid/30 px-1 font-sans text-micro leading-none">A</kbd>
          </Button>
        )}
      </div>
      {isOpen && more && (
        <ul key={itemId} className="mt-1.5 max-h-[30vh] list-disc space-y-1 overflow-y-auto pl-4 marker:text-tone-violet-vivid">
          {points.map(point => <li key={point}>{point}</li>)}
        </ul>
      )}
    </div>
  )
}
