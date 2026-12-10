import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { BookOpenCheck, Highlighter, LibraryBig } from 'lucide-react'
import ReadingSidebarBlock, { type ReadingSidebarItemBlock } from '@/components/lego_blocks/units/ReadingSidebarBlock'
import ReadingMarkCardBlock, { readingMarkWhereBlock } from '@/components/lego_blocks/units/ReadingMarkCardBlock'
import { useMakeReadingThoughtBlock } from '@/components/lego_blocks/hooks/shared/useMakeReadingThoughtBlock'
import { useSessionStateBlock } from '@/components/lego_blocks/hooks/shared/useSessionStateBlock'
import { dispatchReadingSidebarChromeStateBlock, READING_SIDEBAR_CHROME_TOGGLE_EVENT_BLOCK } from '@/services/lego_blocks/units/readingSidebarChromeBlock'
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
   itself by that address, and is handed in here as `children`.

   Pillars: a highlight is a thought-in-waiting (individual thinking), the
   review is where it is turned over again, and the same records are what an
   agent will read to know what the reader found worth marking. */

export type ReadingViewOrch = 'review' | 'highlights' | 'textbooks'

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

export default function ReadingOrch({ textbooksAvailable = false, children }: {
  textbooksAvailable?: boolean
  /** The AI Textbooks view, when the address is its own. */
  children?: ReactNode
}) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const view: ReadingViewOrch = children
    ? 'textbooks'
    : params.get(VIEW_PARAM_ORCH) === 'highlights' ? 'highlights' : 'review'

  /* The side menu can be put away with the top bar's button (or Cmd/Ctrl + \), as in the other tabs. */
  const [sidebarCollapsed, setSidebarCollapsed] = useSessionStateBlock('reading-sidebar-collapsed', false)
  useEffect(() => {
    dispatchReadingSidebarChromeStateBlock({ enabled: true, collapsed: sidebarCollapsed, label: 'Reading' })
    return () => dispatchReadingSidebarChromeStateBlock({ enabled: false, collapsed: false, label: 'Reading' })
  }, [sidebarCollapsed])
  useEffect(() => {
    const handleToggleOrch = () => setSidebarCollapsed((was) => !was)
    window.addEventListener(READING_SIDEBAR_CHROME_TOGGLE_EVENT_BLOCK, handleToggleOrch)
    return () => window.removeEventListener(READING_SIDEBAR_CHROME_TOGGLE_EVENT_BLOCK, handleToggleOrch)
  }, [setSidebarCollapsed])

  const [library, setLibrary] = useState<ReadingLibraryOrch | null>(null)
  const [review, setReview] = useState<ReadingReviewOrch | null>(null)
  const [error, setError] = useState<string | null>(null)
  /* How many of today's cards have been answered in this sitting. */
  const [answered, setAnswered] = useState(0)
  const [saveError, setSaveError] = useState<string | null>(null)

  /* Loaded when the tab is opened, and again when it comes back to the front.
     Nothing here runs on a timer (docs/contracts/ENERGY.md). */
  const loadOrch = useCallback(async () => {
    try {
      const loaded = await loadReadingLibraryOrch()
      setLibrary(loaded)
      setReview(await loadReadingReviewOrch(loaded))
      setAnswered(0)
      setError(null)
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

  const items = useMemo<ReadingSidebarItemBlock[]>(() => [
    { id: 'review', label: 'Review', icon: BookOpenCheck, count: review ? Math.max(0, review.items.length - answered) : undefined },
    { id: 'highlights', label: 'Highlights', icon: Highlighter, count: library?.total },
    ...(textbooksAvailable ? [{ id: 'textbooks', label: 'AI Textbooks', icon: LibraryBig }] : []),
  ], [answered, library?.total, review, textbooksAvailable])

  const selectViewOrch = useCallback((id: string) => {
    if (id === 'textbooks') navigate('/textbooks')
    else navigate(id === 'highlights' ? `/reading?${VIEW_PARAM_ORCH}=highlights` : '/reading')
  }, [navigate])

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
  }, [current])

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden md:flex-row">
      <ReadingSidebarBlock items={items} activeId={view} onSelect={selectViewOrch} collapsed={sidebarCollapsed} />
      {/* The textbooks' shelf and pages stand on white, and so does a drawing on them (it takes its ground from --background); the lists of marks keep the app's soft grey behind their white cards. */}
      <main className={cn('relative flex min-w-0 flex-1 flex-col overflow-y-auto dark:bg-zinc-950', view === 'textbooks' ? 'bg-white [html:not(.dark):not([data-theme=dark])_&]:[--background:0_0%_100%]' : 'bg-[#F5F5F7]')}>
        {view === 'textbooks' && children}

        {view !== 'textbooks' && error && (
          <p className="px-7 pt-6 text-sm text-red-600 dark:text-red-400">Could not read your highlights: {error}</p>
        )}
        {view !== 'textbooks' && !error && !library && (
          <p className="px-7 pt-6 text-sm text-zinc-500">Reading your highlights.</p>
        )}

        {view === 'review' && library && review && (
          <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-5 py-8 sm:px-7">
            <div className="mb-6 flex items-baseline justify-between">
              <h1 className="text-xl font-semibold tracking-tight">Review</h1>
              {review.items.length > 0 && (
                <p className="text-[13px] tabular-nums text-zinc-500">
                  {Math.min(answered + 1, review.items.length)} of {review.items.length}
                </p>
              )}
            </div>

            {saveError && (
              <p className="mb-4 text-sm text-red-600 dark:text-red-400">
                That answer was not saved, so this highlight will come up again: {saveError}
              </p>
            )}

            {current ? (
              <>
                <div className="rounded-2xl border border-border/60 bg-background p-6 shadow-sm sm:p-8">
                  <ReadingMarkCardBlock mark={current.mark} size="card" />
                  <button
                    type="button"
                    onClick={() => openSourceOrch(navigate, current.source, current)}
                    className="mt-6 block text-left text-[13px] text-zinc-500 underline-offset-2 hover:text-foreground hover:underline"
                  >
                    {current.source.title || current.source.path}
                    {readingMarkWhereBlock(current.mark) && ` · ${readingMarkWhereBlock(current.mark)}`}
                  </button>
                </div>
                <div className="mt-5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => gradeOrch('keep')}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-zinc-900 px-6 text-sm font-medium text-white transition-colors hover:bg-zinc-700 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
                  >
                    Keep
                  </button>
                  <button
                    type="button"
                    onClick={() => gradeOrch('less')}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-border px-5 text-sm transition-colors hover:bg-zinc-200/60 dark:hover:bg-zinc-800"
                  >
                    Show less often
                  </button>
                  <button
                    type="button"
                    onClick={() => gradeOrch('never')}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full px-4 text-sm text-zinc-500 transition-colors hover:bg-zinc-200/60 hover:text-foreground dark:hover:bg-zinc-800"
                  >
                    Don’t show again
                  </button>
                  <button
                    type="button"
                    disabled={thought.busy}
                    onClick={() => void thought.makeThought(current.source, current.id, current.mark)}
                    className="ml-auto inline-flex min-h-[44px] items-center justify-center rounded-full border border-border px-5 text-sm transition-colors hover:bg-zinc-200/60 disabled:opacity-50 dark:hover:bg-zinc-800"
                  >
                    Make a thought
                  </button>
                </div>
                {thought.error && (
                  <p className="mt-3 text-sm text-red-600 dark:text-red-400">Could not make the note: {thought.error}</p>
                )}
              </>
            ) : (
              <div className="rounded-2xl border border-border/60 bg-background p-8 text-sm text-zinc-500">
                {library.total === 0
                  ? 'Nothing to review yet. Highlight something while you read and it will come back here, starting the day after.'
                  : review.items.length > 0 || review.reviewedToday > 0
                    ? `That is today’s review.${review.waiting > 0 ? ` ${review.waiting} more are waiting for the days ahead.` : ''}`
                    : 'Nothing is due today. New highlights come up the day after you make them.'}
              </div>
            )}
          </div>
        )}

        {view === 'highlights' && library && (
          <div className="mx-auto w-full max-w-3xl px-5 py-8 sm:px-7">
            <h1 className="mb-6 text-xl font-semibold tracking-tight">Highlights</h1>
            {library.sources.length === 0 && (
              <p className="text-sm text-zinc-500">No highlights yet. They appear here as you mark what you read.</p>
            )}
            {library.sources.map(({ source, marks }) => (
              <section key={source.id} className="mb-8">
                <button
                  type="button"
                  onClick={() => openSourceOrch(navigate, source)}
                  className="mb-3 flex w-full items-baseline justify-between gap-3 text-left"
                >
                  <span className="truncate text-[15px] font-semibold underline-offset-2 hover:underline">
                    {source.title || source.path}
                  </span>
                  <span className="shrink-0 text-[12px] tabular-nums text-zinc-500">{marks.length}</span>
                </button>
                <ul className="divide-y divide-border/60 overflow-hidden rounded-2xl border border-border/60 bg-background">
                  {listRowsOrch(marks).map(({ first: { id, mark }, rest }) => (
                    <li key={id}>
                      <button
                        type="button"
                        onClick={() => openSourceOrch(navigate, source, { id, mark })}
                        className="block w-full px-4 py-3.5 text-left transition-colors hover:bg-muted/50 active:bg-muted"
                      >
                        <ReadingMarkCardBlock mark={mark} inkWith={rest} />
                        {readingMarkWhereBlock(mark) && (
                          <p className="mt-1.5 pl-4 text-[12px] text-zinc-500">{readingMarkWhereBlock(mark)}{rest.length > 0 && ' \u00B7 handwriting'}</p>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}
