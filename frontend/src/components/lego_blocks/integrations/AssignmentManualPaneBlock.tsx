import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronRight, CircleSlash, Link2, Sparkles, Wand2, X } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import {
  draftUndertakingForSessionsOrch,
  type AssignmentDraft,
} from '@/services/orchestrators/assignmentDraftOrch'
import {
  disposeSessionsOrch,
  mintFromSelectionOrch,
  type QueueSessionBlock,
} from '@/services/orchestrators/assignmentQueueOrch'
import { EmptyStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { listUndertakingTitlesOrch, listUnfedTasksOrch } from '@/services/orchestrators/aiActivityUndertakingOrch'
import { listSectionsBlock } from '@/services/lego_blocks/integrations/aiActivityUndertakingStoreBlock'
import ActionBlock from '@/components/lego_blocks/units/AssignmentActionBlock'
import InlineEditorBlock, { preloadInlineEditorBlock, type InlineEditorBlockHandle } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import type { Task } from '@/services/lego_blocks/units/aiActivityTaskBlock'
import { cn } from '@/lib/utils'

/**
 * The other half of the queue: the sessions nothing has proposed for.
 *
 * The queue proper could only ever answer a question an AI pass had already
 * asked. Everything else — 251 of 267 undisposed sessions on the day this was
 * written — was counted in the header and rendered nowhere, and the only remedy
 * offered was "ask Kai to take a pass". That made an automated pass a
 * prerequisite for human judgement in a feature whose contract says the
 * opposite: AI proposes, **a human mints**, and every session gets a disposition.
 * A backlog you are not allowed to touch until a model has had an opinion about
 * it is not a queue, it is a waiting room.
 *
 * It is shaped like an inbox, and that is not decoration. The first version put
 * the projects in a chip rail across the top; with 24 project keys it wrapped to
 * three lines and ate half the panel before a single session, which turned a
 * decision surface into a control panel. Folders on the left is the shape people
 * already know for "one list, many sources", it costs a fixed 224px instead of a
 * variable third of the height, and it makes the per-project pass the default
 * way to work rather than a filter you have to think to apply.
 *
 * The rest follows the queue's rules rather than inventing its own:
 *
 * - **Selection is scoped to one project**, always. A disposition is a
 *   per-project write, so a cross-project selection has no meaning it could be
 *   given. Picking a folder makes that structural; in All, touching a session in
 *   another project starts a fresh selection there rather than being a dead
 *   click.
 * - **Bulk affordances first.** At this scale a per-row pass is the thing that
 *   doesn't happen: select-all-shown plus a duration floor turn "251 sessions"
 *   into a handful of decisions.
 * - **A mint here asks for the head.** Granularity is calibrated against it
 *   (ASSIGNMENT.md: 2–4 per active week), and an undertaking minted from a bare
 *   title is the one that can't be told apart from its neighbours later. It is
 *   the slow path on purpose.
 * - **Origin is `manual`** and the verdicts log `proposed: null`, which
 *   calibration already skips — a human's own decision is never counted as
 *   evidence for or against a band that made no claim.
 */

interface Props {
  /** The whole unproposed backlog, across every project. */
  sessions: QueueSessionBlock[]
  onReload: () => Promise<void>
  onOpenChain: (session: QueueSessionBlock) => void
}

type Stage =
  | { kind: 'idle' }
  /** Filing into an undertaking that already exists. */
  | { kind: 'file' }
  /** Minting a new one — title, where it lands, what it is, what fed it. */
  | { kind: 'mint' }
  /** A drafted match against an undertaking that already exists, waiting on the
   *  human. Its own stage rather than a pre-filled `file` search because the
   *  answer to "is this the same work?" is yes/no, not a search box. */
  | { kind: 'draft'; draft: AssignmentDraft }

const DURATION_FLOORS = [
  { minutes: 0, label: 'Any' },
  { minutes: 5, label: '5m+' },
  { minutes: 15, label: '15m+' },
  { minutes: 45, label: '45m+' },
]

/** A session the digest clocked under a minute still happened. Rounding it to
 *  "0m" made a real session read as a broken row. */
function minutesLabelBlock(minutes: number): string {
  return minutes < 1 ? '<1m' : `${minutes}m`
}

export default function AssignmentManualPaneBlock({ sessions, onReload, onOpenChain }: Props) {
  const [folder, setFolder] = useState<string | null>(null)
  const [projectId, setProjectId] = useState<string | null>(null)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [floor, setFloor] = useState(0)
  const [stage, setStage] = useState<Stage>({ kind: 'idle' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [titles, setTitles] = useState<Array<{ key: string; title: string }>>([])
  const [sections, setSections] = useState<Array<{ key: string; title: string }>>([])
  const [tasks, setTasks] = useState<Task[]>([])

  const [query, setQuery] = useState('')
  const [draftTitle, setDraftTitle] = useState('')
  const [draftSection, setDraftSection] = useState('')
  const [draftHead, setDraftHead] = useState('')
  const draftHeadRef = useRef<InlineEditorBlockHandle | null>(null)
  useEffect(() => { preloadInlineEditorBlock() }, [])
  const [taskQuery, setTaskQuery] = useState('')
  const [fedBy, setFedBy] = useState<ReadonlySet<string>>(new Set())
  const [drafting, setDrafting] = useState(false)
  /** The draft's own sentence about why, kept beside the fields it filled so a
   *  pre-filled form never looks like something the human already wrote. */
  const [draftNote, setDraftNote] = useState<string | null>(null)

  /** The folders: every project with anything unsorted, busiest first. Counted
   *  before the duration floor, so raising the floor never makes a project look
   *  finished when it isn't. */
  const folders = useMemo(() => {
    const counts = new Map<string, number>()
    for (const session of sessions) counts.set(session.projectId, (counts.get(session.projectId) ?? 0) + 1)
    return [...counts.entries()]
      .map(([id, count]) => ({ id, count }))
      .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
  }, [sessions])

  // A folder whose last session was just disposed of would leave an empty list
  // with no obvious way back. Fall to All.
  useEffect(() => {
    if (folder && !folders.some(entry => entry.id === folder)) setFolder(null)
  }, [folder, folders])

  const visible = useMemo(
    () =>
      sessions
        .filter(session => (!folder || session.projectId === folder) && session.activeMinutes >= floor)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [sessions, folder, floor],
  )

  // Only what is visible *and* in the selected project can be acted on. Derived
  // rather than pruned on every filter change, so raising the floor hides rows
  // without silently dropping them from a selection you already made — lower it
  // again and they are still picked.
  const actionable = useMemo(
    () => visible.filter(session => session.projectId === projectId && selected.has(session.sessionId)),
    [visible, projectId, selected],
  )

  // The pickers belong to the project the selection is in, not the page's — the
  // same rule the proposal card follows, and for the same reason: offering one
  // project's undertakings while filing another's session lets one keystroke stamp
  // across a boundary nothing on screen shows.
  useEffect(() => {
    if (!projectId) return
    let alive = true
    void listUndertakingTitlesOrch(projectId).then(list => { if (alive) setTitles(list) })
    void listSectionsBlock(projectId).then(list => {
      if (!alive) return
      setSections(list)
      setDraftSection(current => current || list[0]?.key || '')
    })
    void listUnfedTasksOrch(projectId).then(list => { if (alive) setTasks(list) }).catch(() => {})
    return () => { alive = false }
  }, [projectId])

  const reset = useCallback(() => {
    setSelected(new Set())
    setStage({ kind: 'idle' })
    setQuery('')
    setDraftTitle('')
    setDraftHead('')
    setTaskQuery('')
    setFedBy(new Set())
    setDraftNote(null)
  }, [])

  const toggle = useCallback((session: QueueSessionBlock) => {
    setStage({ kind: 'idle' })
    setSelected(prev => {
      // A session from a different project restarts the selection there rather
      // than joining it: one disposition, one project.
      if (session.projectId !== projectId) {
        setProjectId(session.projectId)
        return new Set([session.sessionId])
      }
      const next = new Set(prev)
      if (next.has(session.sessionId)) next.delete(session.sessionId)
      else next.add(session.sessionId)
      return next
    })
  }, [projectId])

  const selectAllIn = useCallback((project: string) => {
    setProjectId(project)
    setSelected(new Set(visible.filter(c => c.projectId === project).map(c => c.sessionId)))
    setStage({ kind: 'idle' })
  }, [visible])

  const run = useCallback(
    async (work: () => Promise<void>) => {
      if (busy) return
      setBusy(true)
      setError(null)
      try {
        await work()
        reset()
        await onReload()
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        setBusy(false)
      }
    },
    [busy, reset, onReload],
  )

  const sessionIds = actionable.map(session => session.sessionId)

  const fileInto = (key: string) =>
    void run(async () => {
      if (!projectId) return
      await disposeSessionsOrch({
        sessionIds,
        projectId,
        // No pass claimed these, so there is nothing to score the verdict
        // against. Null is the honest record, and calibration skips it.
        proposed: null,
        confidence: 0,
        target: { kind: 'existing', key },
      })
    })

  const bucket = () =>
    void run(async () => {
      if (!projectId) return
      await disposeSessionsOrch({
        sessionIds,
        projectId,
        proposed: null,
        confidence: 0,
        target: { kind: 'bucket' },
      })
    })

  /** Ask the configured AI-activity provider what this selection *is*.
   *
   *  It fills the form; it never submits it. Both of its answers land in front
   *  of the human as a question — a matched undertaking as "is this the same
   *  work?", a new one as a mint form with the fields already typed. That is
   *  the contract's shape: AI proposes, a human mints. */
  const propose = () => {
    if (!projectId || drafting || busy || sessionIds.length === 0) return
    setDrafting(true)
    setError(null)
    void draftUndertakingForSessionsOrch({ projectId, sessionIds })
      .then(draft => {
        setDraftTitle(draft.title)
        setDraftHead(draft.head)
        if (draft.sectionKey) setDraftSection(draft.sectionKey)
        setDraftNote(draft.rationale)
        setStage(draft.kind === 'existing' && draft.existingKey ? { kind: 'draft', draft } : { kind: 'mint' })
      })
      .catch(err => setError(err instanceof Error ? err.message : String(err)))
      .finally(() => setDrafting(false))
  }

  const mint = () =>
    void run(async () => {
      if (!projectId) return
      await mintFromSelectionOrch({
        projectId,
        title: draftTitle.trim(),
        section: draftSection || undefined,
        head: draftHead.trim(),
        sessionIds,
        fedBy: [...fedBy],
      })
    })

  /** Uncapped on purpose: the list scrolls. A cap here once hid every
   *  undertaking past the eighth, which reads as "we only have eight". */
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return titles
    return titles.filter(
      entry => entry.title.toLowerCase().includes(q) || entry.key.toLowerCase().includes(q),
    )
  }, [titles, query])

  const taskMatches = useMemo(() => {
    const q = taskQuery.trim().toLowerCase()
    if (!q) return tasks
    return tasks.filter(
      task => task.title.toLowerCase().includes(q) || task.ticket.toLowerCase().includes(q),
    )
  }, [tasks, taskQuery])

  /** In All, rows carry their project as a heading; inside a folder that would
   *  be the same word 72 times. */
  const groups = useMemo(() => {
    if (folder) return [{ id: folder, rows: visible }]
    const byProject = new Map<string, QueueSessionBlock[]>()
    for (const session of visible) {
      const list = byProject.get(session.projectId) ?? []
      list.push(session)
      byProject.set(session.projectId, list)
    }
    return [...byProject.entries()].map(([id, rows]) => ({ id, rows }))
  }, [visible, folder])

  if (sessions.length === 0) {
    return (
      <EmptyStateBlock fill done title="Nothing left to sort" description="Every session here has either a suggestion waiting for you or an answer already." />
    )
  }

  return (
    <div className="flex min-h-0 flex-1">
      <nav className="hidden w-56 shrink-0 flex-col overflow-y-auto border-r border-border py-2 md:flex">
        <FolderBlock
          active={folder === null}
          onClick={() => setFolder(null)}
          label="All sessions"
          count={sessions.length}
        />
        <div className="my-1.5 border-t border-border" />
        {folders.map(entry => (
          <FolderBlock
            key={entry.id}
            active={folder === entry.id}
            onClick={() => setFolder(entry.id)}
            label={entry.id}
            count={entry.count}
          />
        ))}
      </nav>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* z-20 and opaque: it sits above a scroll container whose own sticky
            headers are z-10, and a header a row can paint through is the
            artifact this replaced. */}
        <div className="relative z-20 flex shrink-0 items-center gap-2 border-b border-border bg-background px-4 py-2">
          <h3 className="truncate text-sm font-medium">{folder ?? 'All sessions'}</h3>
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
            {visible.length}
          </span>
          <div className="ml-auto flex shrink-0 items-center gap-0.5">
            {DURATION_FLOORS.map(entry => (
              <button
                key={entry.minutes}
                onClick={() => setFloor(entry.minutes)}
                className={cn(
                  'rounded px-1.5 py-0.5 text-caption transition-colors',
                  floor === entry.minutes
                    ? 'bg-muted font-medium text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {entry.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <p className="shrink-0 border-b border-border bg-destructive-vivid/10 px-4 py-2 text-xs text-destructive-strong">
            {error}
          </p>
        )}

        {/* No top padding. A sticky child pins to the container's padding edge,
            so any `pt` here leaves a strip above the group header that rows
            scroll through — which is what made this look broken. */}
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          {visible.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">
              Nothing that long here. Try a shorter floor.
            </p>
          ) : (
            groups.map(group => (
              <section key={group.id} className="group/section">
                {!folder && (
                  // Bled to the container's edges (`-mx-2 px-5`) and fully
                  // opaque. A translucent sticky header over a scrolling list is
                  // the compositing artifact that had rows ghosting through it.
                  <div className="sticky top-0 z-10 -mx-2 flex items-center gap-2 border-b border-border/60 bg-background px-5 pb-1.5 pt-2.5">
                    <span className="text-caption font-medium uppercase tracking-wide text-muted-foreground">
                      {group.id}
                    </span>
                    <span className="text-caption tabular-nums text-muted-foreground/50">
                      {group.rows.length}
                    </span>
                  </div>
                )}
                <ul className={cn(folder ? 'pt-1.5' : 'pt-1')}>
                  {group.rows.map(session => {
                    const picked = selected.has(session.sessionId) && session.projectId === projectId
                    return (
                      <li key={session.sessionId} className="group/row flex items-center">
                        <button
                          onClick={() => toggle(session)}
                          aria-pressed={picked}
                          className={cn(
                            'flex min-w-0 flex-1 items-center gap-3 rounded-md px-3 py-2 text-left text-sm transition-colors',
                            picked ? 'bg-primary/[0.07]' : 'hover:bg-muted/60',
                          )}
                        >
                          {/* Styled, not a native checkbox — the panel it sits in
                              has its own type and tone, and a system control in
                              the middle of it reads as a form someone bolted on. */}
                          <span
                            className={cn(
                              'flex h-[15px] w-[15px] shrink-0 items-center justify-center rounded-[4px] border transition-colors',
                              picked
                                ? 'border-primary bg-primary text-primary-foreground'
                                : 'border-border group-hover/row:border-foreground/40',
                            )}
                          >
                            {picked && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                          </span>
                          <span className={cn('min-w-0 flex-1 truncate', picked && 'font-medium')}>
                            {session.title}
                          </span>
                          <span className="shrink-0 text-xs tabular-nums text-muted-foreground/70">
                            {session.date}
                          </span>
                          {/* The disposition is really about sessions; the session
                              is just how they were grouped. One and nine are not
                              the same decision. */}
                          <span
                            className="w-14 shrink-0 text-right text-xs tabular-nums text-muted-foreground/70"
                            title="1 session"
                          >
                            {1} sess
                          </span>
                          <span className="w-10 shrink-0 text-right text-xs tabular-nums text-muted-foreground/70">
                            {minutesLabelBlock(session.activeMinutes)}
                          </span>
                        </button>
                        {/* The transcript, same slide-over the proposal card
                            uses. For a session from months ago the title alone is
                            not enough to decide what it was. */}
                        <button
                          onClick={() => onOpenChain(session)}
                          title="Open the transcript"
                          aria-label={`Open the transcript for ${session.title}`}
                          className="mr-1 shrink-0 rounded p-1 text-muted-foreground/40 opacity-0 transition-opacity hover:bg-muted hover:text-foreground focus:opacity-100 group-hover/row:opacity-100"
                        >
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))
          )}
        </div>

        <footer className="shrink-0 border-t border-border px-4 py-2.5">
          {actionable.length === 0 ? (
            <div className="flex items-center gap-3">
              <p className="text-xs text-muted-foreground">
                Pick the sessions that were one piece of work.
              </p>
              {visible.length > 0 && (
                <button
                  onClick={() => selectAllIn(folder ?? groups[0].id)}
                  className="ml-auto rounded-md border border-border px-2.5 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  Select all {folder ? 'shown' : `in ${groups[0].id}`}
                </button>
              )}
            </div>
          ) : stage.kind === 'file' ? (
            <div>
              <div className="flex items-center gap-2">
                <APP_ICONS.search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <input
                  autoFocus
                  value={query}
                  onChange={event => setQuery(event.target.value)}
                  onKeyDown={event => {
                    if (event.key === 'Escape') {
                      event.stopPropagation()
                      setStage({ kind: 'idle' })
                    }
                  }}
                  placeholder="Add to which undertaking?"
                  className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-ring"
                />
                {/* Escape works, but a search box with no way out visible reads
                    as a dead end to anyone who doesn't already know that. */}
                <button
                  onClick={() => setStage({ kind: 'idle' })}
                  className="shrink-0 rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  Cancel
                </button>
              </div>
              <ul className="mt-2 max-h-64 space-y-0.5 overflow-y-auto">
                {matches.map(entry => (
                  <li key={entry.key}>
                    <button
                      onClick={() => fileInto(entry.key)}
                      className="w-full truncate rounded px-2 py-1.5 text-left text-sm hover:bg-muted"
                    >
                      {entry.title}
                    </button>
                  </li>
                ))}
                {matches.length === 0 && (
                  <li>
                    <button
                      onClick={() => setStage({ kind: 'mint' })}
                      className="w-full rounded px-2 py-1.5 text-left text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      Nothing matches — create one instead.
                    </button>
                  </li>
                )}
              </ul>
            </div>
          ) : stage.kind === 'draft' ? (
            <div className="space-y-2.5">
              <div className="flex items-baseline gap-2">
                <Wand2 className="h-3.5 w-3.5 shrink-0 translate-y-0.5 text-primary" />
                <div className="min-w-0">
                  <p className="text-sm">
                    Looks like more of{' '}
                    <span className="font-semibold">{stage.draft.existingTitle}</span>
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    {stage.draft.rationale}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <ActionBlock
                  icon={ChevronRight}
                  label={`File ${actionable.length} into it`}
                  primary
                  disabled={busy}
                  onClick={() => fileInto(stage.draft.existingKey as string)}
                />
                <ActionBlock
                  icon={Sparkles}
                  label="No — new undertaking"
                  disabled={busy}
                  onClick={() => setStage({ kind: 'mint' })}
                />
                <button
                  onClick={() => { setStage({ kind: 'idle' }); setDraftNote(null) }}
                  className="rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : stage.kind === 'mint' ? (
            <div className="space-y-2.5">
              {draftNote && (
                <p className="flex items-baseline gap-1.5 text-xs leading-relaxed text-muted-foreground">
                  <Wand2 className="h-3 w-3 shrink-0 translate-y-0.5 text-primary" />
                  <span className="min-w-0">{draftNote}</span>
                </p>
              )}
              <InlineEditorBlock
                autoFocus
                value={draftTitle}
                onChange={setDraftTitle}
                markdown={false}
                placeholder="What is this piece of work called?"
                ariaLabel="Title"
                className="w-full overflow-hidden rounded-md border border-input bg-background px-2.5 py-1.5 text-base font-semibold tracking-tight focus-within:border-ring"
              />
              {/* Required, not optional. The head is the sentence granularity is
                  judged against, and a title alone is what makes two
                  undertakings indistinguishable six months later. */}
              <div
                onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); draftHeadRef.current?.focus() } }}
                className="w-full cursor-text rounded-md border border-input bg-background px-2.5 py-1.5 text-sm leading-relaxed focus-within:border-ring"
              >
                <InlineEditorBlock
                  ref={draftHeadRef}
                  value={draftHead}
                  onChange={setDraftHead}
                  multiline
                  submitOn="mod-enter"
                  placeholder="What is it, in a sentence? (this is what tells it apart later)"
                  ariaLabel="What is it, in a sentence?"
                  style={{ minHeight: `${2 * 1.625}em` }}
                />
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-caption uppercase tracking-wide text-muted-foreground">
                <span className="rounded bg-muted px-1.5 py-0.5 font-medium">{projectId}</span>
                <label className="flex items-center gap-1 normal-case tracking-normal">
                  <span className="text-muted-foreground/70">in</span>
                  <select
                    value={draftSection}
                    onChange={event => setDraftSection(event.target.value)}
                    className="rounded border border-transparent bg-muted px-1.5 py-0.5 text-caption font-medium text-foreground outline-none hover:border-border focus:border-ring"
                  >
                    {sections.map(entry => (
                      <option key={entry.key} value={entry.key}>{entry.title}</option>
                    ))}
                  </select>
                </label>
                <span className="normal-case tracking-normal">
                  {actionable.length} session{actionable.length === 1 ? '' : 's'}
                  {fedBy.size > 0 && <> · {fedBy.size} task{fedBy.size === 1 ? '' : 's'}</>}
                </span>
              </div>

              {tasks.length > 0 && (
                <div>
                  <div className="flex items-center gap-1.5">
                    <Link2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <input
                      value={taskQuery}
                      onChange={event => setTaskQuery(event.target.value)}
                      placeholder="Did a task feed this? Search the ones nothing has answered…"
                      className="w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs outline-none focus:border-ring"
                    />
                  </div>
                  {taskQuery.trim() && (
                    <ul className="mt-1.5 max-h-28 space-y-px overflow-y-auto">
                      {taskMatches.map(task => {
                        const picked = fedBy.has(task.ticket)
                        return (
                          <li key={task.ticket}>
                            <button
                              onClick={() =>
                                setFedBy(prev => {
                                  const next = new Set(prev)
                                  if (next.has(task.ticket)) next.delete(task.ticket)
                                  else next.add(task.ticket)
                                  return next
                                })
                              }
                              className={cn(
                                'flex w-full items-baseline gap-2 rounded px-2 py-1 text-left text-xs',
                                picked ? 'bg-primary/10 text-foreground' : 'hover:bg-muted',
                              )}
                            >
                              {/* The same open/engaged glyph the task rows use —
                                  filled means it is linked. */}
                              <span className={cn('shrink-0', picked ? 'text-primary' : 'text-muted-foreground/50')}>
                                {picked ? '◆' : '◇'}
                              </span>
                              <span className="min-w-0 flex-1 truncate">{task.title}</span>
                              <span className="shrink-0 tabular-nums text-muted-foreground/60">
                                {task.ticket}
                              </span>
                            </button>
                          </li>
                        )
                      })}
                      {taskMatches.length === 0 && (
                        <li className="px-2 py-1 text-xs text-muted-foreground">No task matches.</li>
                      )}
                    </ul>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2">
                <ActionBlock
                  icon={Sparkles}
                  label={`Create and file ${actionable.length}`}
                  primary
                  disabled={!draftTitle.trim() || !draftHead.trim() || busy}
                  onClick={mint}
                />
                <ActionBlock
                  icon={drafting ? APP_ICONS.loading : Wand2}
                  label={drafting ? 'Drafting…' : 'Draft with AI'}
                  disabled={drafting || busy}
                  onClick={propose}
                />
                <button
                  onClick={() => setStage({ kind: 'idle' })}
                  className="rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  Cancel
                </button>
                {draftTitle.trim() && !draftHead.trim() && (
                  <span className="text-caption text-muted-foreground">
                    A sentence, then it can be created.
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm">
                <span className="font-medium tabular-nums">{actionable.length}</span> selected
                {!folder && <> in <span className="font-medium">{projectId}</span></>}
              </span>
              {busy && <APP_ICONS.loading className="h-4 w-4 animate-spin text-muted-foreground" />}
              <div className="ml-auto flex flex-wrap items-center gap-2">
                {/* Drafting is not its own decision — it is help with the one
                    decision the mint form asks for, so it lives inside that
                    form rather than competing with it out here. */}
                <ActionBlock icon={Sparkles} label="New undertaking" primary onClick={() => setStage({ kind: 'mint' })} />
                <ActionBlock icon={ChevronRight} label="Add to existing" onClick={() => setStage({ kind: 'file' })} />
                {/* Not a delete. This session keeps existing and keeps its
                    transcript — "not an undertaking" is a disposition, and a
                    trash can made an answer look like a destruction. */}
                <ActionBlock icon={CircleSlash} label="Not an undertaking" onClick={bucket} />
                <button
                  onClick={reset}
                  aria-label="Clear the selection"
                  className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </footer>
      </div>
    </div>
  )
}

function FolderBlock({
  active,
  onClick,
  label,
  count,
}: {
  active: boolean
  onClick: () => void
  label: string
  count: number
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs transition-colors',
        active ? 'bg-muted' : 'hover:bg-muted/50',
      )}
    >
      <span className={cn('min-w-0 flex-1 truncate', active ? 'font-medium text-foreground' : 'text-muted-foreground')}>
        {label}
      </span>
      <span className="shrink-0 tabular-nums text-muted-foreground/60">{count}</span>
    </button>
  )
}
