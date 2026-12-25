import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { Fragment, Suspense, lazy, useMemo, useState, type ReactNode } from 'react'
import { wakingDayBlock } from '@/services/lego_blocks/units/wakingDayBlock'
import { Check, Plus } from 'lucide-react'
import AiActivityDayTokensBlock from '@/components/lego_blocks/units/AiActivityDayTokensBlock'
import { cn } from '@/lib/utils'
import { isReadingSource, isManualSource, type ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { getManualSession } from '@/services/lego_blocks/integrations/manualSessionBlock'
import type { ManualSessionRecord } from '@/services/lego_blocks/units/manualSessionParserBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import AiActivitySittingDetailBlock from '@/components/lego_blocks/integrations/AiActivitySittingDetailBlock'
import AiActivitySittingRowBlock from '@/components/lego_blocks/units/AiActivitySittingRowBlock'
import { chainsMarkdownBlock, dayTokensBlock } from '@/components/lego_blocks/units/aiActivityChainTextBlock'
import ChainTranscriptSlideOverLazyBlock from '@/components/lego_blocks/integrations/ChainTranscriptSlideOverLazyBlock'
import ReadingSessionEditModalBlock from '@/components/lego_blocks/integrations/ReadingSessionEditModalBlock'
import { useTabTaskBlock } from '@/components/lego_blocks/hooks/useTabTaskBlock'
import { showTabErrorNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { useSessionLimitSharesBlock } from '@/components/lego_blocks/hooks/units/useSessionLimitSharesBlock'
import { isLiveBlock } from '@/services/lego_blocks/units/aiActivityLivenessBlock'
import { useVisibleIntervalBlock } from '@/components/lego_blocks/hooks/shared/useVisibleIntervalBlock'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import ContextMenuBlock, { type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { loadVaultGraph } from '@/services/orchestrators/vaultGraphOrch'
import ChipBadgeBlock from '@/components/lego_blocks/units/ChipBadgeBlock'
import { StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'

const SessionGraphSlideOverBlock = lazy(
  () => import('@/components/lego_blocks/integrations/SessionGraphSlideOverBlock'),
)
const ManualSessionEditModalBlock = lazy(
  () => import('@/components/lego_blocks/integrations/ManualSessionEditModalBlock'),
)

/** How often to re-check whether any visible session is still live. Coarse on
 *  purpose: the thing being watched is a 10-minute settle window, so a minute
 *  of lag on the orb switching off is invisible, and matching the app's other
 *  slow clocks (`useTimeOfDayBlock`) keeps the wakeups aligned. */
const LIVE_TICK_MS = 60_000

/** Warm the shared graph snapshot on peek-intent (row hover) so the first open
 *  is instant; loadVaultGraph dedupes in-flight + reuses its 5-min snapshot. */
function warmVaultGraph() {
  void loadVaultGraph().catch(() => {})
}

interface AiActivityDayTableBlockProps {
  /** Title shown above the table (e.g. day or range label). */
  title: string
  /** Shown in place of `title` above the table, at regular weight — for a host
   *  that already names the date in its own heading and only needs this line
   *  to add something (the weekday). `title` still heads the copied Markdown. */
  heading?: string
  /** Narrow host (a phone page): each row restacks into three lines — project
   *  and duration, the topic, then time and message count — instead of five
   *  columns that pan sideways with the topic off-screen. Same table and same
   *  row behaviour underneath; only the layout changes. */
  stacked?: boolean
  /** Chains to display, in display order. */
  chains: ActivityChain[]
  /** Still being read, so none yet is not "none". */
  loading?: boolean
  /** Optional summary line above the table (e.g. "14 sessions · 176 msgs"). */
  summary?: string
  /** When set, rows whose project matches get a tinted background — mirrors the
   *  chip filter so the user can see which rows the filter is highlighting. */
  highlightProject?: string | null
  /** When set, rows whose calendar date doesn't match get a day-divider above
   *  them so the user can see when the table crosses midnight (overnight tail). */
  anchorDateIso?: string | null
  /** Called when a reading-session edit lands. Caller should refresh AI
   *  activity so the new times propagate to the timeline, totals, heatmap, etc. */
  onReadingEdited?: () => void
  /** Controller mode (vault graph): clicking a row selects the chain so the
   *  graph can zoom to the notes it touched, in addition to expanding it. */
  onSelectChain?: (chain: ActivityChain) => void
  /** Key of the chain currently selected as the graph lens (controller mode). */
  selectedChainKey?: string | null
  /** Peek mode (home AI-activity card, not the graph page): ⌘-click a row or
   *  right-click → "Show in graph" opens a slideover with the session's files
   *  lit and zoomed. Off by default so the graph page keeps its inline lens. */
  enableGraphPeek?: boolean
  /** When set, a "+ Log session" button appears in the header and manual rows
   *  are editable. undefined = feature not wired here; false = wired but the
   *  writeAiActivity opt-in is off (button disabled with a nudge). */
  manualSessionsEnabled?: boolean
  /** Existing project labels for the manual-session combobox (noise excluded). */
  knownProjects?: string[]
  /** Called after a manual session is created/edited/deleted so the caller
   *  refreshes AI activity. */
  onManualChanged?: () => void
}

function fmtDividerDate(iso: string): string {
  return new Date(iso + 'T00:00:00').toLocaleDateString(appLocaleBlock(), { weekday: 'short', month: 'short', day: 'numeric' })
}

interface RowMenuAt { chain: ActivityChain; x: number; y: number }

/** Draws the table again each minute while a session in it is live, so that its light goes out by itself. */
function useRedrawWhileLive(chains: ActivityChain[]) {
  // Liveness is a statement about wall-clock quiet, so it goes stale on its own
  // without any data changing: a row that was live when the panel opened stops
  // being live SESSION_SETTLE_MS after its last message, with no re-render to
  // notice. This tick exists solely to re-evaluate it.
  //
  // Gated twice, per the energy contract: `useVisibleIntervalBlock` stops it in
  // a background window, and the `anyLive ? … : null` period means the timer
  // does not exist at all unless something on screen is actually live — which
  // is the normal case, since the settle window is only 10 minutes. When the
  // last live session settles, the next tick flips `anyLive` false and the
  // interval tears itself down. New activity arrives as a new `chains` array,
  // which recomputes `anyLive` against a fresh clock and starts it again.
  const [clockTick, setClockTick] = useState(0)
  const anyLive = useMemo(
    () => chains.some(c => isLiveBlock(c.endedIso ?? c.startedIso)),
    // clockTick is a deliberate dependency: it is the only thing that makes
    // this re-read the clock when the chain list has not changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chains, clockTick],
  )
  useVisibleIntervalBlock(() => setClockTick(t => t + 1), anyLive ? LIVE_TICK_MS : null)
}

function useCopyRows(title: string, summary: string | undefined) {
  const [copied, setCopied] = useState(false)
  /** Copy `rows` as the drill-down Markdown — the whole table, or one row of it.
   *  Same builder either way, so a single row copies with the same header and
   *  hidden token/cost columns the full table carries. */
  const copyRowsAsMarkdown = async (rows: ActivityChain[]) => {
    try {
      const md = chainsMarkdownBlock(title, summary, rows)
      await navigator.clipboard.writeText(md)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard can be denied (permissions, insecure context) — fail quietly
      // rather than throwing.
    }
  }
  return { copied, copyRowsAsMarkdown }
}

/** "+ Log session" sits where the next row would go, at the foot of the table
 *  (or inside the empty-day box), the way a list offers its own "add" line. As
 *  a chip beside the heading it was a control a long way from the rows it
 *  makes, with nothing else on its side of the card. */
function LogSessionButton({ canWrite, onPress }: { canWrite: boolean; onPress: () => void }) {
  return (
    <button
      type="button"
      onClick={() => canWrite && onPress()}
      disabled={!canWrite}
      className={cn(
        'inline-flex w-full items-center gap-1.5 px-3 py-2 [@media(pointer:coarse)]:min-h-11 text-left text-label leading-4 transition-colors',
        'outline-none focus-visible:bg-foreground/[0.04]',
        canWrite
          ? 'text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground'
          : 'cursor-not-allowed text-muted-foreground/40',
      )}
      title={canWrite
        ? 'Log a session by hand (e.g. "painting 4h") — it shows on the timeline and totals.'
        : 'To log sessions by hand, turn on “Saved in your folder” in Settings → Activity.'}
    >
      <Plus className="h-3 w-3" />
      Log session
    </button>
  )
}

function TableHeading({ title, heading, summary, copied }: Pick<AiActivityDayTableBlockProps, 'title' | 'heading' | 'summary'> & { copied: boolean }) {
  return (
    // px-3 matches the cells' own padding, so the heading starts on the same line
    // as the first column's text instead of out at the box's border.
    <div className="flex items-baseline justify-between gap-3 px-3">
      <div>
        <h4
          className={cn(
            'text-reading leading-5 text-foreground',
            // A host-supplied heading is a caption under the host's own
            // title, so it does not get a title's weight.
            heading ? 'font-normal' : 'font-semibold',
          )}
        >
          {heading ?? title}
        </h4>
        {summary && (
          <p className="text-caption text-muted-foreground">{summary}</p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {/* Copy lives in the right-click menu now — see `RowMenu`. It is a
            once-in-a-while action, and a permanent chip for it competed with
            the ones that are not. The confirmation stays: a clipboard write
            that says nothing is indistinguishable from one that failed. */}
        {copied && (
          <ChipBadgeBlock tone="good" size="sm" icon={Check}>Copied</ChipBadgeBlock>
        )}
      </div>
    </div>
  )
}

function EmptyDay({ loading, foot }: { loading: boolean; foot: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-lg border border-border/40 bg-card/40 text-label leading-4 text-muted-foreground">
      <div className="py-1.5">
        <StateLineBlock kind={loading ? 'waiting' : 'empty'}>{loading ? 'Reading the sessions' : 'No sessions on this day.'}</StateLineBlock>
      </div>
      {foot && <div className="border-t border-border/30">{foot}</div>}
    </div>
  )
}

/** The table without its rows: how it pans, its columns and their names. `foot` is its last line. */
function TableFrame({ stacked, foot, children }: { stacked: boolean; foot: ReactNode; children: ReactNode }) {
  return (
    <div
      className="overflow-x-auto rounded-lg border border-border/40 bg-card/40"
      style={{ touchAction: 'pan-x pan-y', WebkitOverflowScrolling: 'touch' }}
    >
      {/* overflow-x-auto + the table's min-width make the table pan
          horizontally on narrow screens (iPhone) instead of crushing the
          fixed columns to nothing; touch-action pan-x re-enables horizontal
          drag inside the shell's pan-y-only main scroller. */}
      {/* table-layout: fixed so colgroup widths are authoritative AND a wide
          `colSpan` cell (the expanded row's full topic text) cannot stretch
          the table past its container — long topics wrap inside the row
          instead of running off the right edge. */}
      <table
        className={cn('w-full text-label leading-4', stacked && 'block')}
        style={stacked ? undefined : { tableLayout: 'fixed', minWidth: 600 }}
      >
        {/* Explicit column widths so the Topic column takes the remaining
            space instead of fighting with the natural widths of the other
            cells. Without this, Time gets too much breathing room and
            Topic is squashed to ~10 chars. */}
        {!stacked && (
        <colgroup>
          <col style={{ width: '170px' }} />
          <col style={{ width: '90px' }} />
          <col style={{ width: '130px' }} />
          <col style={{ width: '88px' }} />
          <col />
        </colgroup>
        )}
        <thead className={stacked ? 'hidden' : undefined}>
          <tr className="border-b border-border/30 text-left text-caption text-muted-foreground">
            <th className="px-3 py-1.5 font-medium">Time</th>
            <th className="px-3 py-1.5 text-right font-medium">Duration</th>
            <th className="px-3 py-1.5 font-medium">Project</th>
            <th className="px-3 py-1.5 text-right font-medium">Messages</th>
            <th className="px-3 py-1.5 font-medium">Topic</th>
          </tr>
        </thead>
        <tbody className={stacked ? 'block' : undefined}>
          {children}
        </tbody>
        {foot && (
          <tfoot className={stacked ? 'block' : undefined}>
            <tr className={cn('border-t border-border/30', stacked && 'block')}>
              <td colSpan={5} className={cn('p-0', stacked && 'block')}>
                {foot}
              </td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}

function DayDivider({ date, anchorDateIso, stacked }: { date: string; anchorDateIso: string | null; stacked: boolean }) {
  return (
    <tr className={cn('border-y border-border/30 bg-muted/20', stacked && 'block')}>
      <td colSpan={5} className={cn('px-3 py-1 text-caption text-muted-foreground', stacked &&'block')}>
        {fmtDividerDate(date)}
        {anchorDateIso && date > anchorDateIso && (
          <span className="ml-1.5 text-muted-foreground">· overnight tail</span>
        )}
      </td>
    </tr>
  )
}

/** What a row opens to, across all its columns. */
function DetailRow({ stacked, children }: { stacked: boolean; children: ReactNode }) {
  return (
    <tr className={cn('border-b border-border/20 bg-foreground/[0.02]', stacked && 'block')}>
      <td
        colSpan={5}
        className={cn('space-y-2 px-3 py-2 text-caption text-muted-foreground', stacked && 'block')}
        // The zeroes make the cell as wide as its columns, so
        // that long unbroken text wraps in it; the fixed
        // layout alone does not always. Stacked, the cell is a
        // block and sizes itself.
        style={stacked ? undefined : { width: 0, maxWidth: 0 }}
      >
        {children}
      </td>
    </tr>
  )
}

function RowMenu({ at, canPeek, onClose, onPeek, onTranscript, onCopyRow, onCopyTable }: {
  at: RowMenuAt
  canPeek: boolean
  onClose: () => void
  onPeek: (chain: ActivityChain) => void
  onTranscript: (chain: ActivityChain) => void
  onCopyRow: (chain: ActivityChain) => void
  onCopyTable: () => void
}) {
  return (
    <ContextMenuBlock
      position={{ x: at.x, y: at.y }}
      onClose={onClose}
      entries={([
        // Graph + transcript only where they lead somewhere; copy always.
        canPeek && !isManualSource(at.chain.source) && {
          key: 'show-in-graph',
          label: 'Show in graph',
          onClick: () => { onPeek(at.chain); onClose() },
        },
        canPeek &&
          !isManualSource(at.chain.source) &&
          !isReadingSource(at.chain.source) && {
            key: 'open-transcript',
            label: 'Open transcript',
            onClick: () => { onTranscript(at.chain); onClose() },
          },
        { key: 'copy-sep', kind: 'separator' as const },
        {
          key: 'copy-row',
          label: 'Copy row as Markdown',
          onClick: () => { onCopyRow(at.chain); onClose() },
        },
        {
          key: 'copy-table',
          label: 'Copy table as Markdown',
          onClick: () => { onCopyTable(); onClose() },
        },
      ].filter(Boolean)) as ContextMenuEntryBlock[]}
    />
  )
}

export default function AiActivityDayTableBlock({
  title,
  heading,
  stacked = false,
  chains,
  loading = false,
  summary,
  highlightProject = null,
  anchorDateIso = null,
  onReadingEdited,
  onSelectChain,
  selectedChainKey = null,
  enableGraphPeek = false,
  manualSessionsEnabled,
  knownProjects = [],
  onManualChanged,
}: AiActivityDayTableBlockProps) {
  const { hostRef, isDark } = useDarkModeClassBlock()
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
  const [transcriptChain, setTranscriptChain] = useState<ActivityChain | null>(null)
  const [editingChain, setEditingChain] = useState<ActivityChain | null>(null)
  const [peekChain, setPeekChain] = useState<ActivityChain | null>(null)
  const [rowMenu, setRowMenu] = useState<RowMenuAt | null>(null)
  const [manualModal, setManualModal] = useState<
    { mode: 'create' } | { mode: 'edit'; record: ManualSessionRecord } | null
  >(null)

  useRedrawWhileLive(chains)


  // A manual chain carries the record key on its (single) session; the note
  // isn't on the chain, so load the full record before opening the editor.
  const manualEdit = useTabTaskBlock(async (chain: ActivityChain) => {
    const key = chain.sessions[0]?.sessionId
    if (!key) return
    const record = await getManualSession(getVaultFS(), key).catch((cause: unknown) => { showTabErrorNoticeBlock('This session could not be opened', cause) })
    if (record) setManualModal({ mode: 'edit', record })
  }, { on: chain => ({ key: chain.sessions[0]?.sessionId ?? '', says: 'Opening…' }) })

  // How much of the plan's limits each sitting used. Keyed on `chains` so a
  // refresh that brings new activity also brings its share.
  const limitShares = useSessionLimitSharesBlock(chains)

  // Sort by start time, oldest first for chronological reading.
  const sorted = useMemo(
    () => [...chains].sort((a, b) => Date.parse(a.startedIso) - Date.parse(b.startedIso)),
    [chains],
  )

  const dayTotals = useMemo(() => dayTokensBlock(sorted), [sorted])

  const { copied, copyRowsAsMarkdown } = useCopyRows(title, summary)

  const logSessionButton = manualSessionsEnabled !== undefined && (
    <LogSessionButton canWrite={manualSessionsEnabled} onPress={() => setManualModal({ mode: 'create' })} />
  )

  return (
    <div ref={hostRef} className="space-y-2">
      <TableHeading title={title} heading={heading} summary={summary} copied={copied} />
      {sorted.length === 0 ? (
        <EmptyDay loading={loading} foot={logSessionButton} />
      ) : (
        <TableFrame stacked={stacked} foot={logSessionButton}>
          {sorted.map((c, index) => {
            const rowDate = wakingDayBlock(c.startedIso)
            // A divider where the table goes on to another day than the one clicked, or than the row before.
            const dateAbove = index > 0 ? wakingDayBlock(sorted[index - 1].startedIso) : anchorDateIso ?? rowDate
            const showDivider = rowDate !== dateAbove
            const isExpanded = expandedKey === c.key
            return (
              <Fragment key={c.key}>
                {showDivider && <DayDivider date={rowDate} anchorDateIso={anchorDateIso} stacked={stacked} />}
                <AiActivitySittingRowBlock
                  chain={c}
                  isDark={isDark}
                  stacked={stacked}
                  isExpanded={isExpanded}
                  isHighlighted={highlightProject != null && c.project === highlightProject}
                  isSelected={selectedChainKey === c.key}
                  canPeek={enableGraphPeek}
                  zoomsGraph={onSelectChain !== undefined}
                  onPress={(chain) => {
                    onSelectChain?.(chain)
                    setExpandedKey(prev => (prev === chain.key ? null : chain.key))
                  }}
                  onPeek={setPeekChain}
                  onNear={warmVaultGraph}
                  onMenu={(chain, at) => setRowMenu({ chain, ...at })}
                />
                {isExpanded && (
                  <DetailRow stacked={stacked}>
                    <AiActivitySittingDetailBlock
                      chain={c}
                      limitShares={limitShares}
                      canPeek={enableGraphPeek}
                      canEditManual={manualSessionsEnabled === true}
                      isOpeningManual={Boolean(manualEdit.doing[c.sessions[0]?.sessionId ?? ''])}
                      onTranscript={setTranscriptChain}
                      onPeek={setPeekChain}
                      onNear={warmVaultGraph}
                      onEditManual={(chain) => { void manualEdit.run(chain) }}
                      onEditReading={setEditingChain}
                    />
                  </DetailRow>
                )}
              </Fragment>
            )
          })}
        </TableFrame>
      )}
      <AiActivityDayTokensBlock totals={dayTotals} chainCount={sorted.length} folded={stacked} />
      <ChainTranscriptSlideOverLazyBlock chain={transcriptChain} onClose={() => setTranscriptChain(null)} />
      {rowMenu && (
        <RowMenu
          at={rowMenu}
          canPeek={enableGraphPeek}
          onClose={() => setRowMenu(null)}
          onPeek={setPeekChain}
          onTranscript={setTranscriptChain}
          onCopyRow={(chain) => { void copyRowsAsMarkdown([chain]) }}
          onCopyTable={() => { void copyRowsAsMarkdown(sorted) }}
        />
      )}
      {peekChain && (
        <Suspense fallback={null}>
          <SessionGraphSlideOverBlock chain={peekChain} onClose={() => setPeekChain(null)} />
        </Suspense>
      )}
      {manualModal && (
        <Suspense fallback={null}>
          <ManualSessionEditModalBlock
            record={manualModal.mode === 'edit' ? manualModal.record : null}
            knownProjects={knownProjects}
            defaultDateIso={anchorDateIso}
            onClose={() => setManualModal(null)}
            onSaved={() => { onManualChanged?.() }}
          />
        </Suspense>
      )}
      {editingChain && (
        <ReadingSessionEditModalBlock
          chain={editingChain}
          dayChains={sorted}
          onClose={() => setEditingChain(null)}
          onSaved={() => {
            setEditingChain(null)
            onReadingEdited?.()
          }}
        />
      )}
    </div>
  )
}
