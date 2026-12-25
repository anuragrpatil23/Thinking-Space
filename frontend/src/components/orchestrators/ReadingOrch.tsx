import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { SwipeRowBlock } from '@/components/lego_blocks/units/ui/SwipeRowBlock'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { BannerBlock, EmptyStateBlock, ErrorStateBlock, LoadingStateBlock, StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { cn } from '@/lib/utils'
import { BookOpenCheck, Check, Highlighter, LibraryBig, TrendingDown, type LucideIcon } from 'lucide-react'
import { WorkspaceShellBlock } from '@/components/lego_blocks/integrations/WorkspaceShellBlock'
import { WorkspaceSidebarBlock } from '@/components/lego_blocks/units/ui/WorkspaceSidebarBlock'
import ReadingMarkCardBlock, { readingMarkWhereBlock } from '@/components/lego_blocks/units/ReadingMarkCardBlock'
import { useMakeReadingThoughtBlock } from '@/components/lego_blocks/hooks/shared/useMakeReadingThoughtBlock'
import { useReadingStartBlock } from '@/components/lego_blocks/hooks/shared/useReadingStartBlock'
import { useReadingViewCountsBlock } from '@/components/lego_blocks/hooks/shared/useReadingViewCountsBlock'
import { READING_VIEWS_FOUND_BLOCK } from '@/components/lego_blocks/units/readingViewsFoundBlock'
import ReadingFoundViewBlock from '@/components/lego_blocks/units/ReadingFoundViewBlock'
import { useUILayoutBlock } from '@/components/lego_blocks/hooks/shared/useUILayoutBlock'
import { useWorkspaceShellBlock } from '@/components/lego_blocks/hooks/useWorkspaceShellBlock'
import { readingSidebarChromeBlock } from '@/services/lego_blocks/units/readingSidebarChromeBlock'
import { PageBarBlock } from '@/components/lego_blocks/units/ui/PageBarBlock'
import { HeadingBlock } from '@/components/lego_blocks/units/ui/HeadingBlock'
import { panelClassBlock, WorkspacePanelBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import {
  loadReadingLibraryOrch,
  loadReadingReviewOrch,
  recordReadingReviewOrch,
  requestReadingJumpOrch,
  type ReadingLibraryOrch,
  type ReadingMarkBlock,
  type ReadingMarkSourceBlock,
  type ReadingReviewGradeBlock,
  type ReadingReviewOrch,
} from '@/services/orchestrators/readingLibraryOrch'

/* The Reading tab: what you have marked while reading, and a few of those
   marks brought back each day.

   Laid out like the F9 and si-research tabs — views in a sidebar, the view
   itself beside it. "AI Textbooks" is one of the views when this build has
   them; it keeps its own address (/textbooks) because it navigates within
   itself by that address, and is handed in here as `children`. A build may
   find more views on disk (readingViewsFoundBlock); each is /reading?view=<id>.

   Why it is here: a highlight is a thought-in-waiting, and the review is
   where it is turned over again. The records are plain files, so they are also
   what an agent will read to know what the reader found worth marking. */

const VIEW_PARAM_ORCH = 'view'

/* The rows of one document's list. Handwriting is saved a few strokes at a time, so a page of pencil notes is
   many marks; shown one to a row they bury the highlights. Ink marks that follow one another on the same page,
   and carry no words of their own, are one row. Nothing is changed in the store: this is only how they are listed. */
function listRowsOrch<T extends { id: string; mark: ReadingMarkBlock }>(marks: readonly T[]): { first: T; rest: ReadingMarkBlock[] }[] {
  const rows: { first: T; rest: ReadingMarkBlock[] }[] = []
  const bare = (mark: ReadingMarkBlock) => mark.kind === 'ink' && !mark.quote && !mark.note
  for (const item of marks) {
    const last = rows[rows.length - 1]
    if (last && bare(item.mark) && bare(last.first.mark) && typeof item.mark.loc.page === 'number' && item.mark.loc.page === last.first.mark.loc.page) last.rest.push(item.mark)
    else rows.push({ first: item, rest: [] })
  }
  return rows
}

/* Open the document, at the mark when one is given. */
function openSourceOrch(
  navigate: ReturnType<typeof useNavigate>,
  source: ReadingMarkSourceBlock,
  at?: { id: string; mark: ReadingMarkBlock },
): void {
  if (!source.path) return
  if (at) {
    requestReadingJumpOrch({
      path: source.path,
      markId: at.id,
      page: at.mark.loc.page,
      cfi: at.mark.loc.cfi,
      quote: at.mark.quote,
    })
  }
  navigate(`/thinking-space?file=${encodeURIComponent(source.path)}`)
}

type ReadingPropsOrch = {
  textbooksAvailable?: boolean
  /** The AI Textbooks view, when the address is its own. */
  children?: ReactNode
}

/* The tab opens on AI Textbooks when this build has them, and on Review when it does not. Review then has its
   own address (/reading?view=review), as Highlights does. */
export default function ReadingOrch(props: ReadingPropsOrch) {
  const [params] = useSearchParams()
  if (props.textbooksAvailable && !props.children && !params.get(VIEW_PARAM_ORCH)) return <Navigate to="/textbooks" replace />
  return <ReadingViewsOrch {...props} />
}

/* The marks, and today's review of them. */
function useReadingLoadedOrch() {
  const [library, setLibrary] = useState<ReadingLibraryOrch | null>(null)
  const [review, setReview] = useState<ReadingReviewOrch | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reviewError, setReviewError] = useState<string | null>(null)
  /* How many of today's cards have been answered in this sitting. */
  const [answered, setAnswered] = useState(0)

  /* Loaded when the tab is opened, and again when it comes back to the front.
     Nothing here runs on a timer (docs/contracts/ENERGY.md). */
  const loadOrch = useCallback(async () => {
    try {
      const loaded = await loadReadingLibraryOrch()
      setLibrary(loaded)
      setError(null)
      try {
        setReview(await loadReadingReviewOrch(loaded))
        setAnswered(0)
        setReviewError(null)
      } catch (cause) {
        setReviewError(cause instanceof Error ? cause.message : String(cause))
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    }
  }, [])

  useEffect(() => {
    void loadOrch()
    const handleVisibilityOrch = () => {
      if (document.visibilityState === 'visible') void loadOrch()
    }
    document.addEventListener('visibilitychange', handleVisibilityOrch)
    return () => document.removeEventListener('visibilitychange', handleVisibilityOrch)
  }, [loadOrch])
  return { library, review, error, reviewError, load: loadOrch, answered, setAnswered }
}

/* What could not be read, instead of a page that says there is nothing. */
function NotReadOrch({ error, reviewError, onRetry }: { error: string | null; reviewError: string | null; onRetry: () => void }) {
  if (error) return <ErrorStateBlock fill title="Your highlights could not be read" description={error} onRetry={onRetry} />
  if (!reviewError) return null
  return <ErrorStateBlock fill title="Your earlier answers could not be read" description={`Nothing is brought up until they can be, or cards you have answered would come again. ${reviewError}`} onRetry={onRetry} />
}

/** What the review says when no card is up. */
function restOrch(library: ReadingLibraryOrch, review: ReadingReviewOrch): { title: string; description?: string } {
  if (library.total === 0) {
    return library.unread > 0
      ? { title: 'Your highlights could not be read just now' }
      : { title: 'Nothing to review yet', description: 'Highlight something while you read and it will come back here, starting the day after.' }
  }
  if (review.items.length === 0 && review.reviewedToday === 0) {
    return { title: 'Nothing is due today', description: 'New highlights come up the day after you make them.' }
  }
  return { title: 'That is today’s review', description: review.waiting > 0 ? `${review.waiting} more are waiting for the days ahead.` : undefined }
}

/* Everything marked, by document. */
function HighlightsOrch({ library, onOpen }: { library: ReadingLibraryOrch; onOpen: (source: ReadingMarkSourceBlock, at?: { id: string; mark: ReadingMarkBlock }) => void }) {
  return (
    <PageBarBlock title="Highlights" className="mx-auto w-full max-w-3xl px-5 py-8 max-sm:pt-0 sm:px-7">
      <HeadingBlock level="page">Highlights</HeadingBlock>
      {library.unread > 0 && (
        <StateLineBlock kind="failed">Some highlights in {library.unread} {library.unread === 1 ? 'document' : 'documents'} could not be read just now.</StateLineBlock>
      )}
      {library.sources.length === 0 && library.unread === 0 && (
        <EmptyStateBlock icon={Highlighter} title="No highlights yet" description="They appear here as you mark what you read." />
      )}
      {library.sources.map(({ source, marks }) => (
        <section key={source.id} className="mb-8">
          <button
            type="button"
            onClick={() => onOpen(source)}
            className="ltm-touch-reach mb-3 flex w-full items-baseline justify-between gap-3 text-left"
          >
            <span className="truncate text-title font-semibold underline-offset-2 hover:underline">
              {source.title || source.path}
            </span>
            <span className="shrink-0 text-label tabular-nums text-muted-foreground">{marks.length}</span>
          </button>
          <ul className={cn(panelClassBlock(), 'divide-y divide-border/60 overflow-hidden')}>
            {listRowsOrch(marks).map(({ first: { id, mark }, rest }) => (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => onOpen(source, { id, mark })}
                  className="block w-full px-4 py-3.5 text-left transition-colors hover:bg-muted/50 active:bg-muted"
                >
                  <ReadingMarkCardBlock mark={mark} inkWith={rest} />
                  {readingMarkWhereBlock(mark) && (
                    <p className="mt-1.5 pl-4 text-label text-muted-foreground">{readingMarkWhereBlock(mark)}{rest.length > 0 && ' \u00B7 handwriting'}</p>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </PageBarBlock>
  )
}

function ReadingViewsOrch({ textbooksAvailable = false, children }: ReadingPropsOrch) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const asked = params.get(VIEW_PARAM_ORCH)
  const found = children ? undefined : READING_VIEWS_FOUND_BLOCK.find(entry => entry.id === asked)
  const view = children ? 'textbooks' : found?.id ?? (asked === 'highlights' ? 'highlights' : 'review')
  const isMarks = view === 'review' || view === 'highlights'

  /* The side menu can be put away with the top bar's button (or Cmd/Ctrl + \), as in the other tabs. */
  const location = useLocation()
  const shell = useWorkspaceShellBlock({
    route: '/reading',
    chrome: readingSidebarChromeBlock,
    label: 'Reading',
    collapsedStorageKey: 'reading-sidebar-collapsed',
    collapsedStorage: 'session',
    opensOnPage: location.search !== '',
  })
  /* On the iPhone a link into Reading while its list is up (a textbook found with search) opens what it names. */
  const place = `${location.pathname}${location.search}`
  const placeRef = useRef(place)
  useEffect(() => {
    if (placeRef.current === place) return
    placeRef.current = place
    if (shell.phoneListMode && location.search) shell.select(() => {})
  }, [location.search, place, shell])

  const { library, review, error, reviewError, load, answered, setAnswered } = useReadingLoadedOrch()
  const [saveError, setSaveError] = useState<string | null>(null)

  const { layout } = useUILayoutBlock()
  const onIos = layout.surface === 'capacitor-ios'
  const openFile = (path: string) => navigate(`/thinking-space?file=${encodeURIComponent(path)}`)
  const { continueReading, hasTextbooks } = useReadingStartBlock({ onIos, onOpen: openFile })
  // Until it is known, the phone's list waits; beside a page the row stands, so that nothing moves for who has some.
  const listTextbooks = textbooksAvailable && (hasTextbooks ?? !onIos)
  const counts = useReadingViewCountsBlock(READING_VIEWS_FOUND_BLOCK)
  const items = useMemo<{ id: string; label: string; icon: LucideIcon; count?: number }[]>(() => [
    ...(listTextbooks ? [{ id: 'textbooks', label: 'AI Textbooks', icon: LibraryBig }] : []),
    ...READING_VIEWS_FOUND_BLOCK.filter(({ id }) => id === view || (counts ? counts.get(id) !== 0 : !onIos))
      .map(({ id, label, icon }) => ({ id, label, icon, count: counts?.get(id) ?? undefined })),
    { id: 'review', label: 'Review', icon: BookOpenCheck, count: review ? Math.max(0, review.items.length - answered) : undefined },
    { id: 'highlights', label: 'Highlights', icon: Highlighter, count: library?.total },
  ], [answered, counts, library?.total, listTextbooks, onIos, review, view])

  const { select } = shell
  const selectViewOrch = useCallback((id: string) => select(() => {
    if (id === 'textbooks') navigate('/textbooks')
    else navigate(`/reading?${VIEW_PARAM_ORCH}=${id}`)
  }), [navigate, select])

  const current = review?.items[answered] ?? null
  const thought = useMakeReadingThoughtBlock()

  const gradeOrch = useCallback((grade: ReadingReviewGradeBlock) => {
    if (!current) return
    setAnswered((count) => count + 1)
    setSaveError(null)
    /* The card moves on at once; the write follows. If it fails the reader is
       told, and the mark simply comes up again tomorrow. */
    void recordReadingReviewOrch(current.key, grade).catch((cause) => {
      setSaveError(cause instanceof Error ? cause.message : String(cause))
    })
  }, [current, setAnswered])

  // Beside a list an empty shelf is not what the tab opens on; on the iPhone the list is up, and nothing opens by itself.
  if (view === 'textbooks' && hasTextbooks === false && layout.mode !== 'phone') return <Navigate to={`/reading?${VIEW_PARAM_ORCH}=review`} replace />

  return (
    <WorkspaceShellBlock
      shell={shell}
      sidebar={(
        <WorkspaceSidebarBlock
          title="Reading"
          ariaLabel="Reading"
          phoneListMode={shell.phoneListMode}
          sections={[...continueReading, {
            id: 'views',
            label: 'Reading',
            phoneLabel: continueReading.length > 0 ? 'From your reading' : undefined,
            items: items.map(({ count, ...item }) => ({ ...item, trailing: count || undefined, active: item.id === view, onSelect: () => selectViewOrch(item.id) })),
          }]}
        />
      )}
      /* The textbooks' shelf and pages, and a found view, stand on white, and so does a drawing on them (it takes its ground from --background); the lists of marks keep the app's soft grey behind their white cards. */
      paneGround={!isMarks ? 'bg-sheet [html:not(.dark):not([data-theme=dark])_&]:[--background:0_0%_100%]' : 'bg-ground'}
      paneClassName={cn(
        'flex flex-col',
        // The native dock floats over the web view; the last row needs room to scroll clear of it.
        shell.phoneDetailMode && 'pb-[calc(var(--ltm-safe-bottom,0px)+5.5rem)]',
      )}
    >
        {view === 'textbooks' && children}
        {found && <ReadingFoundViewBlock key={found.id} view={found} />}

        <NotReadOrch error={isMarks ? error : null} reviewError={view === 'review' && !review ? reviewError : null} onRetry={() => void load()} />
        {isMarks && !error && !library && (
          <LoadingStateBlock shape="pane" label="Reading your highlights" />
        )}

        {view === 'review' && library && review && (
          <PageBarBlock title="Review" className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-5 py-8 max-sm:pt-0 sm:px-7">
            <HeadingBlock
              level="page"
              trailing={review.items.length > 0 && (
                <span className="text-body tabular-nums text-muted-foreground">
                  {Math.min(answered + 1, review.items.length)} of {review.items.length}
                </span>
              )}
            >
              Review
            </HeadingBlock>

            {saveError && (
              <div className="mb-4">
                <BannerBlock tone="bad" title="That answer was not saved, so this highlight will come up again">{saveError}</BannerBlock>
              </div>
            )}

            {current ? (
              <>
                {/* A finger answers on the card itself: right keeps it, left shows it less often. A mouse and a key have the buttons. */}
                <SwipeRowBlock
                  key={current.key}
                  className="rounded-panel shadow-hairline"
                  leading={{ key: 'keep', label: 'Keep', icon: <Check className="h-5 w-5" />, tone: 'accent', onAction: () => gradeOrch('keep') }}
                  trailing={[{ key: 'less', label: 'Less often', icon: <TrendingDown className="h-5 w-5" />, tone: 'muted', onAction: () => gradeOrch('less') }]}
                >
                  <WorkspacePanelBlock className="p-6 sm:p-8">
                    <ReadingMarkCardBlock mark={current.mark} size="card" />
                    <button
                      type="button"
                      onClick={() => openSourceOrch(navigate, current.source, current)}
                      className="ltm-touch-reach mt-6 block text-left text-body text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                    >
                      {current.source.title || current.source.path}
                      {readingMarkWhereBlock(current.mark) && ` · ${readingMarkWhereBlock(current.mark)}`}
                    </button>
                  </WorkspacePanelBlock>
                </SwipeRowBlock>
                {/* On the phone two and two, each as wide as the next; one under another with the system's largest text. */}
                <div className="mt-5 flex flex-wrap items-center gap-2 max-sm:grid max-sm:grid-cols-2 largest-text:grid largest-text:!grid-cols-1">
                  <Button type="button" onClick={() => gradeOrch('keep')} size="lg">Keep</Button>
                  <Button type="button" onClick={() => gradeOrch('less')} variant="outline" size="lg">Show less often</Button>
                  <Button type="button" onClick={() => gradeOrch('never')} variant="outline" size="lg">Don’t show again</Button>
                  <Button
                    type="button"
                    disabled={thought.busy}
                    onClick={() => void thought.makeThought(current.source, current.id, current.mark)}
                    variant="outline" size="lg"
                    className="lg:ml-auto largest-text:!ml-0"
                  >
                    Make a thought
                  </Button>
                </div>
                {thought.error && (
                  <StateLineBlock kind="failed">The note could not be made: {thought.error}</StateLineBlock>
                )}
              </>
            ) : (
              <EmptyStateBlock
                fill
                icon={Highlighter}
                done={library.total > 0}
                {...restOrch(library, review)}
              />
            )}
          </PageBarBlock>
        )}

        {view === 'highlights' && library && <HighlightsOrch library={library} onOpen={(source, at) => openSourceOrch(navigate, source, at)} />}
    </WorkspaceShellBlock>
  )
}
