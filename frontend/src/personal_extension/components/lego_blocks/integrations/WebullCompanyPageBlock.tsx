import CursorTooltipBlock from '@/components/lego_blocks/units/CursorTooltipBlock'
import { useAppWorkAttentionBlock } from '@/components/lego_blocks/hooks/shared/useAppWorkAttentionBlock'
import { Suspense, useMemo, useState, type ReactNode } from 'react'
import { F9PriceChartBlock, type TimedPriceBandBlock } from '../units/F9PriceChartBlock'
import { openExternalUrlOrch } from '@/services/orchestrators/fileSystemOrch'
import { WorkspaceWidePanelBlock } from '@/components/lego_blocks/units/ui/WorkspaceWidePanelBlock'
import { secFilingTitleBlock, secFilingUrlBlock, type SecFilingBlock } from '@/personal_extension/services/lego_blocks/units/secFilingsBlock'
import FileCopyMenuHostBlock, { openFileCopyMenuBlock } from '@/components/lego_blocks/integrations/FileCopyMenuBlock'
import { ChevronRight, Download, Loader2 } from 'lucide-react'
import TickerLogoBlock from '@/personal_extension/components/lego_blocks/units/TickerLogoBlock'
import { useWebullCompanyDossierBlock } from '@/personal_extension/components/lego_blocks/hooks/useWebullCompanyDossierBlock'
import { useValueLineCompanyBlock } from '@/personal_extension/components/lego_blocks/hooks/useValueLineCompanyBlock'
import { useEarningsCallsCompanyBlock } from '@/personal_extension/components/lego_blocks/hooks/useEarningsCallsCompanyBlock'
import { useWebullTrackRecordBlock } from '@/personal_extension/components/lego_blocks/hooks/useWebullTrackRecordBlock'
import { f9SignedMoneyKBlock, type WebullCompanyTrackRecordBlock } from '@/personal_extension/services/lego_blocks/units/webullTrackRecordBlock'
import { F9TrackRowBlock } from '@/personal_extension/components/lego_blocks/units/F9TrackRecordPartsBlock'
import { WorkspaceFactRowBlock, WorkspacePanelBlock, WorkspaceSectionLabelBlock, WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { PrivateFeedDropsBlock, PrivateCompanyGapsBlock, PrivateCompanyNoticedBlock, PrivateCompanyPanelsBlock, readPrivateSecFilingBlock } from '@/personal_extension/components/lego_blocks/units/privatePersonalBlock'
import { valueLineDueBlock, valueLineIssueLabelBlock, valueLineIssueRowsBlock, type ValueLineIssueRowBlock, type WebullResearchFileBlock, type WebullResearchGroupBlock } from '@/personal_extension/services/lego_blocks/units/webullCompanyDossierBlock'
import { useSyncedPriceBlock } from '@/personal_extension/components/lego_blocks/hooks/useSyncedPriceBlock'
import { cn } from '@/lib/utils'


type PriceWindowBlock = '1m' | '1y' | '2y' | 'all'
const PRICE_WINDOW_DAYS_BLOCK: Record<PriceWindowBlock, number> = { '1m': 31, '1y': 365, '2y': 730, all: Number.POSITIVE_INFINITY }

/** The holding numbers, already formatted by the workspace that owns them. */
export interface WebullCompanyHoldingBlock {
  totalCost: string
  portfolioShare: string
  stockCost: string
  stockShare: string
  optionCost: string
  optionShare: string
  pl: string
  plReturn: string
  stockPl: string
  stockPlReturn: string
  optionPl: string
  optionPlReturn: string
  plTone: 'up' | 'down' | null
  stockPlTone: 'up' | 'down' | null
  optionPlTone: 'up' | 'down' | null
}

interface WebullCompanyPageBlockProps {
  ticker: string
  companyName: string | null
  executionRoot: string | null
  /** Share of portfolio cost basis; null when the company is watch-only. */
  costShare: number | null
  /** Last Webull price for the stock; falls back to prices.csv. */
  livePrice: number | null
  /** When livePrice was fetched (ISO); a price without it is treated as undated. */
  livePriceAsOf?: string | null
  holding: WebullCompanyHoldingBlock | null
  positionCount: number
  /** The positions table and its controls, owned by the workspace; none for a company you don't hold. */
  positionsSlot?: ReactNode
  positionsActions?: ReactNode
  /** The same table over the company's closed positions, and how many there are. */
  closedSlot?: ReactNode
  closedActions?: ReactNode
  closedCount?: number
  /** The quiet status line under the side panel: sync time, warnings, tags, diagnostics. */
  footer?: ReactNode
  onOpenFile: (path: string) => void
}

function formatPriceBlock(value: number): string {
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function formatDateBlock(iso: string | null): string {
  if (!iso) return '—'
  const date = new Date(`${iso.slice(0, 10)}T12:00:00`)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

type ValueLinePanelStateBlock = ReturnType<typeof useValueLineCompanyBlock>

// Value Line in the research panel: the newest issue on the row; opening it
// lists every issue — saved ones open, and on the desktop the library's older
// ones download on click (one at a time, so the library sees a reader).
/** The folder a file sits in, for "Copy folder path". */
const folderOfBlock = (path: string) => path.replace(/\/[^/]+$/, '')

function ValueLineRowBlock({ reports, valueLine, expanded, onToggle, onOpenFile }: {
  reports: WebullResearchFileBlock[]
  valueLine: ValueLinePanelStateBlock
  expanded: boolean
  onToggle: () => void
  onOpenFile: (path: string) => void
}) {
  const rows = useMemo(() => valueLineIssueRowsBlock(reports, valueLine.available ? valueLine.issues : null), [reports, valueLine.available, valueLine.issues])
  const latest = reports[0] ?? null
  const status = latest
    ? null
    : valueLine.checking ? 'Fetching…' : valueLine.notCovered ? 'Not covered' : null
  const savedCount = rows.filter(row => row.path).length
  // On the phone, or with one saved issue and nothing more listed, the row opens the report
  const opensDirectly = rows.length === 1 && rows[0].path !== null && !valueLine.available
  const toggle = () => {
    if (!expanded && valueLine.available) valueLine.loadIssues()
    onToggle()
  }
  const open = async (row: ValueLineIssueRowBlock) => {
    if (row.path) {
      onOpenFile(row.path)
      return
    }
    if (!row.issueDate || valueLine.fetchingIssue) return
    const path = await valueLine.fetchIssue(row.issueDate)
    if (path) onOpenFile(path)
  }
  if (!latest && !status && !valueLine.available) return null
  return (
    <div className="border-b border-zinc-200/70 last:border-b-0 dark:border-zinc-800">
      <button
        type="button"
        aria-expanded={opensDirectly ? undefined : expanded}
        onClick={() => (opensDirectly ? onOpenFile(rows[0].path!) : toggle())}
        onContextMenu={(event) => {
          const saved = rows.find(row => row.path)?.path
          if (saved) openFileCopyMenuBlock(event, opensDirectly ? { kind: 'file', path: saved } : { kind: 'folder', path: folderOfBlock(saved) })
        }}
        className="ltm-motion-fast flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-[13px] transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
      >
        <span className="truncate">Value Line</span>
        <span className="flex shrink-0 items-center gap-1 text-zinc-500 dark:text-zinc-400">
          {latest
            ? (
              <>
                {valueLineDueBlock(latest, new Date()) && <span className="text-[11px] text-amber-700 dark:text-amber-400" title="Older than one review cycle (about 13 weeks)">due ·</span>}
                {valueLineIssueLabelBlock(latest)}
              </>
            )
            : status ?? 'None saved'}
          {!opensDirectly && <ChevronRight className={cn('h-3.5 w-3.5 opacity-60 transition-transform', expanded && 'rotate-90')} />}
        </span>
      </button>
      {expanded && (
        <div className="pb-1.5">
          {valueLine.available && (
            <p className="px-4 pb-1 pl-7 text-[11px] text-zinc-500 dark:text-zinc-400">
              {valueLine.issueError
                ? (
                  <>
                    <span className="text-red-600 dark:text-red-400">{valueLine.issueError}</span>
                    <button type="button" onClick={() => valueLine.loadIssues()} className="ml-2 text-sky-600 hover:text-sky-700 dark:text-sky-400">Try again</button>
                  </>
                )
                : valueLine.issues === null
                  ? 'Listing issues from the library…'
                  : `${valueLine.issues.length} ${valueLine.issues.length === 1 ? 'issue' : 'issues'} in the library · ${savedCount} saved`}
            </p>
          )}
          <ul className="max-h-80 overflow-y-auto">
            {rows.map(row => {
              const fetching = valueLine.fetchingIssue !== null && valueLine.fetchingIssue === row.issueDate
              return (
                <li key={row.path ?? row.issueDate ?? row.label}>
                  <button
                    type="button"
                    onClick={() => { void open(row) }}
                    onContextMenu={(event) => {
                      if (row.path) openFileCopyMenuBlock(event, { kind: 'file', path: row.path })
                      else if (row.issueDate && !valueLine.fetchingIssue) {
                        const issueDate = row.issueDate
                        openFileCopyMenuBlock(event, { kind: 'fetch', label: 'Download, then copy file path', fetch: () => valueLine.fetchIssue(issueDate) })
                      }
                    }}
                    disabled={!row.path && Boolean(valueLine.fetchingIssue)}
                    title={row.path ? 'Open' : 'Download from the library and open'}
                    className={cn(
                      'flex w-full items-center justify-between gap-3 px-4 py-1.5 pl-7 text-left text-xs transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/60',
                      row.path ? 'text-zinc-700 hover:text-zinc-900 dark:text-zinc-200' : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200',
                    )}
                  >
                    <span className="truncate">{row.label}</span>
                    {fetching
                      ? <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
                      : row.path
                        ? <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-label="Saved" />
                        : <Download className="h-3 w-3 shrink-0 opacity-60" aria-label="Download" />}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}

// Earnings calls, the newest on the row and the rest folded below it by month
function EarningsCallsRowBlock({ calls, sync, expanded, onToggle, onOpenFile }: {
  calls: WebullResearchFileBlock[]
  sync: { checking: boolean; notCovered: boolean }
  expanded: boolean
  onToggle: () => void
  onOpenFile: (path: string) => void
}) {
  if (calls.length === 0) {
    const note = sync.checking ? 'Fetching…' : sync.notCovered ? 'Not covered' : null
    return note ? (
      <div className="flex items-center justify-between gap-3 border-b border-zinc-200/70 px-4 py-2.5 text-[13px] last:border-b-0 dark:border-zinc-800">
        <span>Earnings calls</span>
        <span className="text-zinc-500 dark:text-zinc-400">{note}</span>
      </div>
    ) : null
  }
  return (
    <div className="border-b border-zinc-200/70 last:border-b-0 dark:border-zinc-800">
      <button
        type="button"
        aria-expanded={calls.length > 1 ? expanded : undefined}
        onClick={() => (calls.length === 1 ? onOpenFile(calls[0].path) : onToggle())}
        onContextMenu={(event) => openFileCopyMenuBlock(event, calls.length === 1 ? { kind: 'file', path: calls[0].path } : { kind: 'folder', path: folderOfBlock(calls[0].path) })}
        className="ltm-motion-fast flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-[13px] transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
      >
        <span className="truncate">Earnings calls</span>
        <span className="flex shrink-0 items-center gap-1 text-zinc-500 dark:text-zinc-400">
          {valueLineIssueLabelBlock(calls[0])}
          {calls.length > 1 && <span className="tabular-nums text-zinc-400"> · {calls.length}</span>}
          {calls.length > 1 && <ChevronRight className={cn('h-3.5 w-3.5 opacity-60 transition-transform', expanded && 'rotate-90')} />}
        </span>
      </button>
      {expanded && (
        <ul className="max-h-80 overflow-y-auto pb-1.5">
          {calls.map(call => (
            <li key={call.path}>
              <button
                type="button"
                onClick={() => onOpenFile(call.path)}
                onContextMenu={(event) => openFileCopyMenuBlock(event, { kind: 'file', path: call.path })}
                className="block w-full truncate px-4 py-1.5 pl-7 text-left text-xs text-zinc-600 transition-colors hover:bg-zinc-50 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800/60"
              >
                {valueLineIssueLabelBlock(call)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const monthLabelBlock = (month: string) => new Date(`${month}-15T12:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
// "Oct 30" this year, "Oct 30, 2025" before
const shortDayBlock = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(day.slice(0, 4) === String(new Date().getFullYear()) ? {} : { year: 'numeric' }) })

/** A row of the research panel that folds out a list: its label, what is newest, and a count. */
function FoldRowBlock({ label, newest, count, expanded, onToggle, onOpenOnly, onContextMenu, children }: {
  label: string
  newest: string
  count: number
  expanded: boolean
  onToggle: () => void
  /** With a single item: open it instead of folding out */
  onOpenOnly?: () => void
  onContextMenu?: (event: React.MouseEvent) => void
  children: React.ReactNode
}) {
  const folds = count > 1 || !onOpenOnly
  return (
    <div className="border-b border-zinc-200/70 last:border-b-0 dark:border-zinc-800">
      <button
        type="button"
        aria-expanded={folds ? expanded : undefined}
        onClick={() => (folds ? onToggle() : onOpenOnly?.())}
        onContextMenu={onContextMenu}
        className="ltm-motion-fast flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-[13px] transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
      >
        <span className="truncate">{label}</span>
        <span className="flex shrink-0 items-center gap-1 text-zinc-500 dark:text-zinc-400">
          {newest}
          {count > 1 && <span className="tabular-nums text-zinc-400"> · {count}</span>}
          {folds && <ChevronRight className={cn('h-3.5 w-3.5 opacity-60 transition-transform', expanded && 'rotate-90')} />}
        </span>
      </button>
      {expanded && <ul className="max-h-80 overflow-y-auto pb-1.5">{children}</ul>}
    </div>
  )
}

const FOLD_ITEM_CLASS = 'flex w-full items-baseline gap-2 px-4 py-1.5 pl-7 text-left text-xs text-zinc-600 transition-colors hover:bg-zinc-50 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800/60'

// The SEC filings the sync lists (filings.csv). Reports (annual, quarterly,
// the proxy) first; the news (8-K, 6-K) folded under them, since a foreign
// company files dozens. Each opens in the app as a note, fetched the first time.
const NEWS_FORMS_BLOCK = new Set(['8-K', '6-K'])

function FilingItemBlock({ f, state, onRead }: { f: SecFilingBlock; state: 'idle' | 'reading' | string; onRead: () => void }) {
  const { title, covers } = secFilingTitleBlock(f)
  const failed = state !== 'idle' && state !== 'reading'
  return (
    <li>
      <button type="button" onClick={onRead} disabled={state === 'reading'} title={`Read it here (form ${f.form})`} className={cn(FOLD_ITEM_CLASS, 'items-start')}>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-zinc-800 dark:text-zinc-200">{title}</span>
          {(covers || state === 'reading' || failed) && (
            <span className={cn('block truncate text-[11px]', failed ? 'text-red-600 dark:text-red-400' : 'text-zinc-500 dark:text-zinc-400')}>
              {state === 'reading' ? 'Fetching from the SEC…' : failed ? state : covers}
            </span>
          )}
        </span>
        <span className="shrink-0 text-right">
          <span className="block tabular-nums text-zinc-500 dark:text-zinc-400">{shortDayBlock(f.date)}</span>
          <span className="block text-[10.5px] text-zinc-400 dark:text-zinc-500">{f.form}</span>
        </span>
      </button>
    </li>
  )
}

function SecFilingsRowBlock({ filings, companyFolder, ticker, expanded, onToggle, onOpenFile }: {
  filings: SecFilingBlock[]
  companyFolder: string | null
  ticker: string
  expanded: boolean
  onToggle: () => void
  onOpenFile: (path: string) => void
}) {
  const [states, setStates] = useState<Record<string, string>>({})
  const [newsOpen, setNewsOpen] = useState(false)
  if (filings.length === 0) return null
  const reports = filings.filter(f => !NEWS_FORMS_BLOCK.has(f.form))
  const news = filings.filter(f => NEWS_FORMS_BLOCK.has(f.form))
  const read = (f: SecFilingBlock) => {
    const key = f.accession
    setStates(s => ({ ...s, [key]: 'reading' }))
    void (companyFolder ? readPrivateSecFilingBlock(companyFolder, ticker, f) : Promise.resolve(null))
      .then((path) => {
        if (path) onOpenFile(path)
        else void openExternalUrlOrch(secFilingUrlBlock(f))
        setStates(s => ({ ...s, [key]: 'idle' }))
      })
      .catch((err: unknown) => setStates(s => ({ ...s, [key]: `Could not fetch it: ${err instanceof Error ? err.message : String(err)}` })))
  }
  const item = (f: SecFilingBlock) => <FilingItemBlock key={`${f.accession}-${f.document}`} f={f} state={states[f.accession] ?? 'idle'} onRead={() => read(f)} />
  const newest = reports[0] ?? filings[0]
  return (
    <FoldRowBlock label="SEC filings" newest={`${secFilingTitleBlock(newest).title} · ${shortDayBlock(newest.date)}`} count={filings.length} expanded={expanded} onToggle={onToggle}>
      {reports.map(item)}
      {news.length > 0 && (
        <li>
          <button type="button" onClick={() => setNewsOpen(v => !v)} aria-expanded={newsOpen} className={cn(FOLD_ITEM_CLASS, 'items-center text-zinc-500 dark:text-zinc-400')}>
            <span className="flex-1">Company news <span className="tabular-nums text-zinc-400">{news.length}</span></span>
            <ChevronRight className={cn('h-3 w-3 opacity-60 transition-transform', newsOpen && 'rotate-90')} />
          </button>
        </li>
      )}
      {newsOpen && news.map(item)}
    </FoldRowBlock>
  )
}

// The annual reports in the vault: each year's 10-K as text, and the booklet to shareholders
function AnnualReportsRowBlock({ reports, expanded, onToggle, onOpenFile }: { reports: WebullResearchFileBlock[]; expanded: boolean; onToggle: () => void; onOpenFile: (path: string) => void }) {
  if (reports.length === 0) return null
  return (
    <FoldRowBlock
      label="Annual reports"
      newest={reports[0].name.slice(0, 4)}
      count={reports.length}
      expanded={expanded}
      onToggle={onToggle}
      onOpenOnly={() => onOpenFile(reports[0].path)}
      onContextMenu={(event) => openFileCopyMenuBlock(event, { kind: 'folder', path: folderOfBlock(reports[0].path) })}
    >
      {reports.map(r => (
        <li key={r.path}>
          <button type="button" onClick={() => onOpenFile(r.path)} onContextMenu={(event) => openFileCopyMenuBlock(event, { kind: 'file', path: r.path })} className={FOLD_ITEM_CLASS}>
            <span className="w-10 shrink-0 tabular-nums text-zinc-800 dark:text-zinc-200">{r.name.slice(0, 4)}</span>
            <span className="min-w-0 flex-1 truncate">{/annual report/i.test(r.name) ? 'Annual report to shareholders' : `Annual report (form ${r.name.slice(5)})`}</span>
          </button>
        </li>
      ))}
    </FoldRowBlock>
  )
}

// The option prices the sync records each trading day, a file a month
function OptionPricesRowBlock({ months, expanded, onToggle, onOpenFile, onShowTable }: { months: WebullResearchFileBlock[]; expanded: boolean; onToggle: () => void; onOpenFile: (path: string) => void; onShowTable?: () => void }) {
  if (months.length === 0) return null
  // With the private folder: this company's row of the Drops table, in a side panel
  if (onShowTable) {
    return (
      <div className="border-b border-zinc-200/70 last:border-b-0 dark:border-zinc-800">
        <button type="button" onClick={onShowTable} className="ltm-motion-fast flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-[13px] transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/60">
          <span className="truncate">Options</span>
          <span className="flex shrink-0 items-center gap-1 text-zinc-500 dark:text-zinc-400">
            {monthLabelBlock(months[0].name)}
            <ChevronRight className="h-3.5 w-3.5 opacity-60" />
          </span>
        </button>
      </div>
    )
  }
  return (
    <FoldRowBlock
      label="Option prices"
      newest={monthLabelBlock(months[0].name)}
      count={months.length}
      expanded={expanded}
      onToggle={onToggle}
      onOpenOnly={() => onOpenFile(months[0].path)}
      onContextMenu={(event) => openFileCopyMenuBlock(event, { kind: 'folder', path: folderOfBlock(months[0].path) })}
    >
      {months.map(m => (
        <li key={m.path}>
          <button type="button" onClick={() => onOpenFile(m.path)} onContextMenu={(event) => openFileCopyMenuBlock(event, { kind: 'file', path: m.path })} className={FOLD_ITEM_CLASS}>
            {monthLabelBlock(m.name)}
          </button>
        </li>
      ))}
    </FoldRowBlock>
  )
}

// Research lives in the side panel: Value Line, the earnings calls, the annual
// reports, the SEC's filings and the option prices first, then each research
// folder folds out its files.
function ResearchPanelBlock({ reports, calls, filings, annualReports, optionMonths, companyFolder, ticker, callsSync, groups, valueLine, onOpenFile }: {
  companyFolder: string | null
  ticker: string
  reports: WebullResearchFileBlock[]
  calls: WebullResearchFileBlock[]
  filings: SecFilingBlock[]
  annualReports: WebullResearchFileBlock[]
  optionMonths: WebullResearchFileBlock[]
  callsSync: { checking: boolean; notCovered: boolean }
  groups: WebullResearchGroupBlock[]
  valueLine: ValueLinePanelStateBlock
  onOpenFile: (path: string) => void
}) {
  const [openGroup, setOpenGroup] = useState<string | null>(null)
  const [dropsOpen, setDropsOpen] = useState(false)
  const toggle = (label: string) => setOpenGroup(prev => (prev === label ? null : label))
  return (
    <WorkspacePanelBlock id="webull-company-research" className="scroll-mt-4 overflow-hidden">
      <ValueLineRowBlock
        reports={reports}
        valueLine={valueLine}
        expanded={openGroup === 'Value Line'}
        onToggle={() => toggle('Value Line')}
        onOpenFile={onOpenFile}
      />
      <EarningsCallsRowBlock
        calls={calls}
        sync={callsSync}
        expanded={openGroup === 'Earnings calls'}
        onToggle={() => toggle('Earnings calls')}
        onOpenFile={onOpenFile}
      />
      <AnnualReportsRowBlock reports={annualReports} expanded={openGroup === 'Annual reports'} onToggle={() => toggle('Annual reports')} onOpenFile={onOpenFile} />
      <SecFilingsRowBlock filings={filings} companyFolder={companyFolder} ticker={ticker} expanded={openGroup === 'SEC filings'} onToggle={() => toggle('SEC filings')} onOpenFile={onOpenFile} />
      <OptionPricesRowBlock
        months={optionMonths}
        expanded={openGroup === 'Option prices'}
        onToggle={() => toggle('Option prices')}
        onOpenFile={onOpenFile}
        onShowTable={PrivateFeedDropsBlock && ticker ? () => setDropsOpen(true) : undefined}
      />
      {groups.map(group => {
        const expanded = openGroup === group.label
        return (
          <div key={group.label} className="border-b border-zinc-200/70 last:border-b-0 dark:border-zinc-800">
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => toggle(group.label)}
              onContextMenu={(event) => { if (group.files[0]) openFileCopyMenuBlock(event, { kind: 'folder', path: folderOfBlock(group.files[0].path) }) }}
              className="ltm-motion-fast flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-[13px] transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
            >
              <span className="truncate">{group.label}</span>
              <span className="flex shrink-0 items-center gap-1 text-zinc-500 dark:text-zinc-400">
                {group.files.length}
                <ChevronRight className={cn('h-3.5 w-3.5 opacity-60 transition-transform', expanded && 'rotate-90')} />
              </span>
            </button>
            {expanded && (
              <ul className="pb-1.5">
                {group.files.map(file => (
                  <li key={file.path}>
                    <button
                      type="button"
                      onClick={() => onOpenFile(file.path)}
                      onContextMenu={(event) => openFileCopyMenuBlock(event, { kind: 'file', path: file.path })}
                      className="block w-full truncate px-4 py-1.5 pl-7 text-left text-xs text-zinc-600 transition-colors hover:bg-zinc-50 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800/60"
                    >
                      {file.name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      })}
      {dropsOpen && PrivateFeedDropsBlock && (
        <WorkspaceWidePanelBlock title={`${ticker} in Drops`} subtitle="Its row of the Drops table: the drop, the valuation, and the calls 4 to 24 months out" onClose={() => setDropsOpen(false)}>
          <Suspense fallback={null}><PrivateFeedDropsBlock groups={{}} only={ticker} /></Suspense>
        </WorkspaceWidePanelBlock>
      )}
    </WorkspacePanelBlock>
  )
}

// How this company's trades have actually turned out, from the Webull
// statements: short- and longer-dated options counted purchase by purchase,
// and shares as dollars in and out.
function TrackRecordPanelBlock({ record, reportPath, onOpenFile }: {
  record: WebullCompanyTrackRecordBlock
  reportPath: string | null
  onOpenFile: (path: string) => void
}) {
  const through = new Date(`${record.throughStatement}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  return (
    <WorkspacePanelBlock className="px-4 py-3.5 text-[13px]">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-semibold">Track record</span>
        <span className="text-xs text-zinc-400" title="From the Webull statements; re-run webull_statements_to_csv.py for newer ones">through {through}</span>
      </div>
      <div className="mt-1 divide-y divide-zinc-200/70 dark:divide-zinc-800">
        {record.shortDated && <F9TrackRowBlock label="Short-dated options" summary={record.shortDated} />}
        {record.longerDated && <F9TrackRowBlock label="Longer-dated options" summary={record.longerDated} />}
        {record.stock && (
          <div className="py-2">
            <div className="flex items-center justify-between gap-3">
              <span className="text-zinc-500 dark:text-zinc-400">Shares</span>
              <span className={cn('font-medium tabular-nums', record.stock.net >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400')}>
                {f9SignedMoneyKBlock(record.stock.net)}
              </span>
            </div>
            <p className="mt-0.5 text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
              bought ${Math.round(record.stock.bought).toLocaleString('en-US')} · sold ${Math.round(record.stock.sold).toLocaleString('en-US')} · held ${Math.round(record.stock.held).toLocaleString('en-US')}
            </p>
          </div>
        )}
      </div>
      {reportPath && (
        <button type="button" onClick={() => onOpenFile(reportPath)} className="mt-1.5 text-xs text-sky-600 hover:text-sky-700 dark:text-sky-400">
          Full history ›
        </button>
      )}
    </WorkspacePanelBlock>
  )
}

export default function WebullCompanyPageBlock({
  ticker,
  companyName,
  executionRoot,
  costShare,
  livePrice,
  livePriceAsOf = null,
  holding,
  positionCount,
  positionsSlot,
  positionsActions,
  closedSlot,
  closedActions,
  closedCount = 0,
  footer,
  onOpenFile,
}: WebullCompanyPageBlockProps) {
  const valueLine = useValueLineCompanyBlock(executionRoot, ticker)
  const callsSync = useEarningsCallsCompanyBlock(executionRoot, ticker)
  const { dossier, loading, error } = useWebullCompanyDossierBlock(executionRoot, ticker, companyName, valueLine.fetchedCount + callsSync.fetchedCount)
  const { record: trackRecord, reportPath } = useWebullTrackRecordBlock(executionRoot, ticker)
  const syncedPrice = useSyncedPriceBlock(executionRoot, ticker)
  // Time studying the company is filed in its folder.
  const workRef = useAppWorkAttentionBlock(executionRoot ? `${executionRoot}/${ticker.toUpperCase()}/company` : null, `${ticker.toUpperCase()} company page`)
  const [privateChartBands, setPrivateChartBands] = useState<TimedPriceBandBlock[]>([])
  const [positionsTab, setPositionsTab] = useState<'open' | 'closed'>('open')
  const [priceWindow, setPriceWindow] = useState<PriceWindowBlock>('2y')
  const [priceChart, setPriceChart] = useState<'price' | 'range'>('price')

  const study = dossier?.study ?? null
  const range = study?.currentRange ?? null
  const prices = useMemo(() => dossier?.prices ?? [], [dossier?.prices])
  const lastClose = prices.length > 0 ? prices[prices.length - 1] : null
  // The 52-week high from the daily closes, as the Drops page shows it: how far
  // below it the price is, when it was, and how many trading days since.
  const yearHigh = useMemo(() => {
    if (prices.length === 0) return null
    const last = prices[prices.length - 1].date
    const d = new Date(`${last}T12:00:00`)
    d.setFullYear(d.getFullYear() - 1)
    const from = d.toISOString().slice(0, 10)
    let best: { date: string; price: number; index: number } | null = null
    prices.forEach((point, index) => {
      if (point.date >= from && (!best || point.price > best.price)) best = { date: point.date, price: point.price, index }
    })
    if (!best) return null
    const b = best as { date: string; price: number; index: number }
    return { price: b.price, date: b.date, daysAgo: prices.length - 1 - b.index }
  }, [prices])
  // One price for the whole page: the newest dated one. A live quote taken
  // after the Webull account was last read wins; otherwise the Webull price
  // wins only when it is at least as new as the latest daily close.
  const current = useMemo((): { price: number; date: string | null; from: string | null } | null => {
    const clock = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : null)
    const quote = syncedPrice?.live && syncedPrice.at ? syncedPrice : null
    if (quote && (!lastClose || quote.day > lastClose.date) && (livePrice === null || !livePriceAsOf || Date.parse(quote.at!) > Date.parse(livePriceAsOf))) {
      return { price: quote.price, date: quote.day, from: `Live quote, ${clock(quote.at)}` }
    }
    const liveDay = livePriceAsOf ? livePriceAsOf.slice(0, 10) : null
    const webull = { price: livePrice ?? 0, date: liveDay, from: livePriceAsOf ? `Webull, ${clock(livePriceAsOf)}` : 'Webull' }
    if (livePrice !== null && (!lastClose || (liveDay !== null && liveDay >= lastClose.date))) return webull
    if (lastClose) return { price: lastClose.price, date: lastClose.date, from: `Close of ${formatDateBlock(lastClose.date)}` }
    return livePrice !== null ? webull : null
  }, [livePrice, livePriceAsOf, lastClose, syncedPrice])
  const price = current?.price ?? null
  // Older than four days (a weekend plus a holiday): shown, but marked, and no range verdict.
  const priceStale = current?.date ? Date.now() - Date.parse(`${current.date}T23:59:59`) > 4 * 86_400_000 : current !== null
  const mid = range ? (range.low + range.high) / 2 : null
  const fromMid = price !== null && mid ? price - mid : null
  const rangePosition = price !== null && range && range.high > range.low
    ? Math.min(1, Math.max(0, (price - range.low) / (range.high - range.low)))
    : null
  const validThroughPassed = study?.validThrough ? study.validThrough < new Date().toISOString().slice(0, 10) : false
  const displayName = dossier?.companyName ?? study?.company ?? companyName ?? null

  const chartPoints = useMemo(() => {
    const days = PRICE_WINDOW_DAYS_BLOCK[priceWindow]
    if (!Number.isFinite(days)) return prices
    const cutoff = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10)
    return prices.filter(point => point.date >= cutoff)
  }, [priceWindow, prices])

  const reports = dossier?.valueLineReports ?? []
  const sublineParts = [
    ticker ? displayName : null,
    costShare !== null ? `Held · ${(costShare * 100).toFixed(costShare >= 0.1 ? 0 : 1)}% of cost` : dossier && !study ? 'Not studied yet' : 'Watchlist',
  ].filter(Boolean)

  return (
    <div ref={workRef} className="grid gap-5 pb-12 lg:grid-cols-[minmax(0,1fr)_minmax(290px,340px)]">
      <FileCopyMenuHostBlock />
      <div className="flex min-w-0 flex-col gap-5">
      <header id="webull-company-overview" className="scroll-mt-4 flex flex-col gap-3">
        {/* The update stamp gets its own row, so the name and the price start on the same line beneath it */}
        {footer && <div className="flex justify-end">{footer}</div>}
        <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3.5">
          {executionRoot && ticker && <TickerLogoBlock ticker={ticker} executionRoot={executionRoot} className="h-11 w-11 shadow-[0_0_0_0.5px_rgba(0,0,0,0.08)]" />}
          <div className="min-w-0">
            <h1 className="text-[26px] font-bold leading-tight tracking-tight">{ticker || displayName}</h1>
            <p className="mt-0.5 text-[13px] text-zinc-500 dark:text-zinc-400">{sublineParts.join(' · ')}</p>
          </div>
        </div>
        {price !== null && (
          <div className="flex flex-col items-end text-right tabular-nums">
            {price !== null && (<>
            <p className="text-[26px] font-semibold leading-tight" title={current?.from ?? undefined}>{formatPriceBlock(price)}</p>
            {/* Two small stacks side by side, as the Drops table sets a row: the figure, then
                what it is and what it is measured against in grey. Hover either for the dollars. */}
            {((fromMid !== null && mid && range) || (yearHigh && yearHigh.price > 0 && price < yearHigh.price)) && (
              <div className="mt-3 flex items-start justify-end gap-7 text-right">
                {fromMid !== null && mid && range ? (
                  <CursorTooltipBlock instant content={`${fromMid >= 0 ? '+' : '−'}${formatPriceBlock(Math.abs(fromMid))} from your range mid of ${formatPriceBlock(mid)}`}>
                    <div className="cursor-default">
                      <p className={cn('text-[15px] font-medium leading-tight', fromMid >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400')}>
                        {fromMid >= 0 ? '+' : '−'}{Math.abs(Math.round((fromMid / mid) * 100))}%
                      </p>
                      <p className="text-[10px] leading-snug text-zinc-500 dark:text-zinc-400">{fromMid >= 0 ? 'above' : 'below'} your range</p>
                      <p className="text-[10px] leading-snug text-zinc-500 dark:text-zinc-400">{formatPriceBlock(range.low)} to {formatPriceBlock(range.high)}</p>
                    </div>
                  </CursorTooltipBlock>
                ) : null}
                {yearHigh && yearHigh.price > 0 && price < yearHigh.price && (
                  <CursorTooltipBlock instant content={`−${formatPriceBlock(yearHigh.price - price)} from the high of ${formatPriceBlock(yearHigh.price)}`}>
                    <div className="cursor-default">
                      <p className="text-[15px] font-medium leading-tight text-red-600 dark:text-red-400">−{Math.round((1 - price / yearHigh.price) * 100)}%</p>
                      <p className="text-[10px] leading-snug text-zinc-500 dark:text-zinc-400">below its high</p>
                      <p className="text-[10px] leading-snug text-zinc-500 dark:text-zinc-400">
                        {formatPriceBlock(yearHigh.price)} on {new Date(`${yearHigh.date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      </p>
                      {yearHigh.daysAgo > 0 && (
                        <p className="text-[10px] leading-snug text-zinc-500 dark:text-zinc-400">{yearHigh.daysAgo} trading {yearHigh.daysAgo === 1 ? 'day' : 'days'} ago</p>
                      )}
                    </div>
                  </CursorTooltipBlock>
                )}
              </div>
            )}
            {(priceStale || !current?.date) && (
              <p className="text-[13px] font-medium text-amber-600 dark:text-amber-400">
                {current?.date ? `Price from ${formatDateBlock(current.date)} · stale` : 'Price date unknown'}
              </p>
            )}
            </>)}
          </div>
        )}
        </div>
      </header>

      {error && <p className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
      {loading && !dossier && <div className="h-1 w-full animate-pulse rounded-full bg-gradient-to-r from-transparent via-primary/40 to-transparent" />}

      <WorkspacePanelBlock className="flex flex-1 flex-col p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {PrivateCompanyPanelsBlock && executionRoot && ticker
            ? <WorkspaceSegmentedBlock ariaLabel="Price chart" value={priceChart} onChange={setPriceChart} options={[{ value: 'price' as const, label: 'Price' }, { value: 'range' as const, label: '365-day range' }]} />
            : <span className="text-[13px] font-semibold">Price</span>}
          <WorkspaceSegmentedBlock
            ariaLabel="Price window"
            value={priceWindow}
            onChange={setPriceWindow}
            options={[{ value: '1m', label: '1M' }, { value: '1y', label: '1Y' }, { value: '2y', label: '2Y' }, { value: 'all', label: 'All' }]}
          />
        </div>
        {priceChart === 'range' && PrivateCompanyPanelsBlock && executionRoot && ticker ? (
          <Suspense fallback={null}>
            <PrivateCompanyPanelsBlock slot="price-range" windowFrom={chartPoints[0]?.date ?? null} ticker={ticker} executionRoot={executionRoot} prices={prices} livePrice={null} studyFrontmatter={null} onOpenFile={onOpenFile} />
          </Suspense>
        ) : chartPoints.length > 1 ? (
          <div
            className="flex min-h-[260px] flex-1"
            onContextMenu={(event) => { if (executionRoot && ticker) openFileCopyMenuBlock(event, { kind: 'file', path: `${executionRoot.replace(/\/+$/, '')}/${ticker}/prices.csv` }) }}
          >
            <F9PriceChartBlock points={chartPoints} range={range} bands={dossier?.bands?.bands ?? []} timedBands={privateChartBands} idKey={ticker || 'company'} />
          </div>
        ) : (
          <p className="py-10 text-center text-sm text-zinc-500">{dossier ? 'No prices yet: they fill in with the next daily pass (Feed → Sources → Prices).' : 'Loading…'}</p>
        )}
      </WorkspacePanelBlock>

      </div>

      <div className="flex min-w-0 flex-col gap-4 lg:row-start-1 lg:col-start-2">
        {holding && (
          <WorkspacePanelBlock className="flex-1 px-5 pb-3 pt-[18px] text-[13px]">
            <p className="font-semibold">Holding</p>
            <p className="mt-2.5 text-2xl font-semibold tabular-nums">{holding.totalCost}</p>
            <p className="mb-1.5 mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">Total cost · {holding.portfolioShare} of portfolio</p>
            <WorkspaceFactRowBlock divided label="Stock" value={holding.stockCost} sub={`${holding.stockShare} of cost`} />
            <WorkspaceFactRowBlock label="Options" value={holding.optionCost} sub={`${holding.optionShare} of cost`} />
            <WorkspaceFactRowBlock divided label="Open P/L" value={holding.pl} sub={holding.plReturn} tone={holding.plTone} />
            <WorkspaceFactRowBlock label="Stock P/L" value={holding.stockPl} sub={holding.stockPlReturn} tone={holding.stockPlTone} />
            <WorkspaceFactRowBlock label="Options P/L" value={holding.optionPl} sub={holding.optionPlReturn} tone={holding.optionPlTone} />
          </WorkspacePanelBlock>
        )}
      </div>

      <div className="min-w-0 space-y-5">
      {PrivateCompanyPanelsBlock && executionRoot && ticker && (
        <Suspense fallback={null}>
          <PrivateCompanyPanelsBlock
            slot="main"
            ticker={ticker}
            executionRoot={executionRoot}
            prices={prices}
            livePrice={current && current.date ? { price: current.price, date: current.date } : null}
            studyFrontmatter={study?.rawFrontmatter ?? null}
            studyFilePath={study?.filePath ?? null}
            onOpenFile={onOpenFile}
            onChartBands={setPrivateChartBands}
          />
        </Suspense>
      )}

      {PrivateCompanyGapsBlock && executionRoot && ticker && (
        <section id="webull-company-gaps" className="scroll-mt-4">
          <Suspense fallback={null}>
            <PrivateCompanyGapsBlock ticker={ticker} executionRoot={executionRoot} onOpenFile={onOpenFile} />
          </Suspense>
        </section>
      )}

      {PrivateCompanyNoticedBlock && executionRoot && ticker && (
        <section id="webull-company-noticed" className="scroll-mt-4">
          <Suspense fallback={null}>
            <PrivateCompanyNoticedBlock ticker={ticker} executionRoot={executionRoot} onOpenFile={onOpenFile} />
          </Suspense>
        </section>
      )}

      {(positionsSlot || (closedSlot && closedCount > 0)) && (() => {
        // Open and closed positions are one table with two tabs.
        const hasClosed = Boolean(closedSlot) && closedCount > 0
        const tab = !positionsSlot ? 'closed' : hasClosed ? positionsTab : 'open'
        return (
          <section id="webull-company-positions" className="scroll-mt-4">
            <WorkspaceSectionLabelBlock trailing={tab === 'open' ? positionsActions : closedActions}>
              <WorkspaceSegmentedBlock
                ariaLabel="Open or closed positions"
                value={tab}
                onChange={setPositionsTab}
                options={[
                  ...(positionsSlot ? [{ value: 'open' as const, label: 'Open', count: positionCount }] : []),
                  ...(hasClosed ? [{ value: 'closed' as const, label: 'Closed', count: closedCount }] : []),
                ]}
              />
            </WorkspaceSectionLabelBlock>
            {tab === 'open' ? positionsSlot : closedSlot}
          </section>
        )
      })()}



      </div>

      <aside aria-label={`${ticker} details`} className="flex min-w-0 flex-col gap-4 self-start">
        {trackRecord && <TrackRecordPanelBlock record={trackRecord} reportPath={reportPath} onOpenFile={onOpenFile} />}

        <WorkspacePanelBlock id="webull-company-study" className="scroll-mt-4 px-4 py-3.5 text-[13px]">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Study</span>
            {study && <button type="button" onClick={() => onOpenFile(study.filePath)} className="text-xs text-sky-600 hover:text-sky-700 dark:text-sky-400">Open</button>}
          </div>
          {study ? (
            <>
              {study.statusRaw && <p className="mt-1 text-zinc-500 dark:text-zinc-400">“{study.statusRaw}”</p>}
              {range && rangePosition !== null && (
                <>
                  <div className="relative mt-3.5 h-1.5 rounded-full bg-emerald-500/15">
                    <span
                      className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_0.5px_rgba(0,0,0,0.25),0_1px_3px_rgba(0,0,0,0.2)]"
                      style={{ left: `${rangePosition * 100}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex justify-between text-xs text-zinc-500 tabular-nums">
                    <span>{formatPriceBlock(range.low)}</span>
                    <span>mid {formatPriceBlock((range.low + range.high) / 2)}</span>
                    <span>{formatPriceBlock(range.high)}</span>
                  </div>
                </>
              )}
              <dl className="mt-2.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                <dt className="text-zinc-500">Range set</dt><dd>{formatDateBlock(range?.setOn ?? null)}</dd>
                <dt className="text-zinc-500">Valid through</dt>
                <dd className={cn(validThroughPassed && 'font-medium text-amber-600 dark:text-amber-400')}>
                  {formatDateBlock(study.validThrough)}{validThroughPassed ? ' · due for review' : ''}
                </dd>
                <dt className="text-zinc-500">Last updated</dt><dd>{formatDateBlock(study.lastUpdated)}</dd>
              </dl>
              {PrivateCompanyPanelsBlock && executionRoot && ticker && (
                <Suspense fallback={null}>
                  <PrivateCompanyPanelsBlock slot="study" ticker={ticker} executionRoot={executionRoot} prices={prices} livePrice={null} studyFrontmatter={study.rawFrontmatter} onOpenFile={onOpenFile} />
                </Suspense>
              )}
              <button type="button" onClick={() => onOpenFile(study.filePath)} className="mt-2.5 text-xs text-sky-600 hover:text-sky-700 dark:text-sky-400">Read full study ›</button>
            </>
          ) : (
            <p className="mt-1 text-zinc-500">{dossier ? `No study record for ${ticker} yet.` : 'Loading…'}</p>
          )}
        </WorkspacePanelBlock>

        {/* Its own card under the study: levels change more often than a study, and companies without one need them too. */}
        {PrivateCompanyPanelsBlock && executionRoot && ticker && (
          <Suspense fallback={null}>
            <PrivateCompanyPanelsBlock slot="levels" ticker={ticker} executionRoot={executionRoot} prices={prices} livePrice={null} studyFrontmatter={study?.rawFrontmatter ?? null} onOpenFile={onOpenFile} />
          </Suspense>
        )}

        {dossier && (dossier.researchFolderPath || reports.length > 0 || dossier.earningsCalls.length > 0 || dossier.filings.length > 0 || dossier.optionMonths.length > 0 || valueLine.available) && (
          <ResearchPanelBlock reports={reports} calls={dossier.earningsCalls} filings={dossier.filings} annualReports={dossier.annualReports} optionMonths={dossier.optionMonths} companyFolder={executionRoot && ticker ? `${executionRoot.replace(/\/+$/, '')}/${ticker}` : null} ticker={ticker} callsSync={callsSync} groups={dossier.researchGroups} valueLine={valueLine} onOpenFile={onOpenFile} />
        )}
      </aside>
    </div>
  )
}
