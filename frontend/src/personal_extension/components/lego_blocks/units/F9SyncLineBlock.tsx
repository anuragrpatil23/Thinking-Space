// The F9 sidebar's last line: how fresh your data is, in a sentence, and the one
// button that syncs yours. Clicking the line opens the sync sheet, the one place
// for everything about syncing:
//   Yours / Whole market  each kind of data with one mark per company of yours
//                         (fresh, due, failed, being fetched), what is coming in,
//                         and a way to run anything;
//   Webull account        the account sync behind the positions: its warnings,
//                         accounts, endpoints and log (handed in by the F9 page).
// Market data is read off F9 sync's ledger (f9SyncOrch). The sentence is about
// yours: the rest of the market catching up behind it is said quietly, in
// companies, never as a count of fetches.
import { useEffect, useState, type ReactNode } from 'react'
import { RefreshCw } from 'lucide-react'
import { type WorkspaceSegmentedOptionBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { cn } from '@/lib/utils'
import { SYNC_ACTION as ACTION, SyncLineBlock, syncWhenBlock as whenBlock } from '@/components/lego_blocks/units/ui/SyncSheetPartsBlock'
import { SyncPanelBlock, type SyncRecentGroupBlock, type SyncRowBlock } from '@/components/lego_blocks/units/ui/SyncPanelBlock'
import { useF9SyncBlock } from '../hooks/useF9AppSyncBlock'
import { WebullApiAccessCheckBlock } from '../integrations/WebullApiAccessCheckBlock'
import type {
  F9SyncDatasetViewBlock,
  F9SyncEngineBlock,
  F9SyncSnapshotBlock,
} from '@/personal_extension/services/orchestrators/f9SyncOrch'
import type { F9SyncScopeBlock } from '@/personal_extension/services/lego_blocks/units/f9SyncPlanBlock'

type SheetTabBlock = F9SyncScopeBlock | 'account'

/** The Webull account's own sync, shown as the sheet's third tab. */
export interface F9SyncAccountBlock {
  details: ReactNode
  warnings: number
  fetchedAt: string | null
}

const OPEN_EVENT = 'ltm:f9-sync-open'
/** Open the sync sheet from anywhere on the F9 page (a header's warnings chip), on a given tab. */
export function openF9SyncPanelBlock(tab: SheetTabBlock = 'yours'): void {
  window.dispatchEvent(new CustomEvent<SheetTabBlock>(OPEN_EVENT, { detail: tab }))
}

const CADENCE: Record<F9SyncDatasetViewBlock['cadence'], string> = {
  daily: 'after each trading day',
  'six-hours': 'every six hours',
  weekly: 'once a week',
  monthly: 'once a month',
  'on-demand': 'only when you ask',
}

const companiesBlock = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'company' : 'companies'}`

/**
 * The state of yours in one sentence, for the line and the sheet's heading, and
 * a second line for what else is going on (the market catching up, when it last synced).
 */
function headlineBlock(snap: F9SyncSnapshotBlock): { text: string; tone: 'busy' | 'bad' | 'due' | 'good' | 'idle'; lastAt: string | null; sub: string } {
  const lastAt = snap.datasets.map(d => d.yours.lastAt).filter((x): x is string => Boolean(x)).sort().pop() ?? null
  if (snap.run && snap.left.yours > 0) return { text: 'Syncing your businesses', tone: 'busy', lastAt, sub: `${companiesBlock(snap.left.yours)} to go` }
  const sub = snap.run ? `The rest of the market is catching up in the background: ${companiesBlock(snap.left.others)} to go`
    : !snap.canSync ? 'Fetching happens in the desktop app'
      : lastAt ? `Last synced ${whenBlock(lastAt)}. Runs by itself after each trading day.` : 'Runs by itself after each trading day'
  const failed = snap.datasets.reduce((n, d) => n + d.yours.failed, 0)
  if (failed > 0) return { text: `${failed} didn't update`, tone: 'bad', lastAt, sub }
  const due = new Set(snap.datasets.flatMap(d => d.cells.filter(c => c.state === 'due').map(c => c.ticker))).size
  if (due > 0) return { text: lastAt ? `${companiesBlock(due)} to bring up to date` : 'Not synced yet', tone: 'due', lastAt, sub }
  return lastAt ? { text: 'Your businesses are up to date', tone: 'good', lastAt, sub } : { text: 'Nothing to sync yet', tone: 'idle', lastAt, sub }
}

/** The sidebar's few words: the time when all is well, else the headline made short. */
function lineTextBlock(head: ReturnType<typeof headlineBlock>): string {
  if (head.tone === 'good' && head.lastAt) return `Synced ${whenBlock(head.lastAt)}`
  if (head.tone === 'busy') return 'Syncing'
  return head.text.replace(/ to bring up to date$/, ' to update')
}

/** One kind of data, as the sync sheet's row: for yours a mark per company, for the market a bar. */
function datasetRowBlock(v: F9SyncDatasetViewBlock, scope: F9SyncScopeBlock, canSync: boolean, onRun: () => void): SyncRowBlock {
  const tally = scope === 'yours' ? v.yours : v.everyone
  const failures = scope === 'yours' ? v.failures.filter(f => f.yours) : v.failures
  const waiting = scope === 'yours' ? v.waitingYours : v.waiting
  // On Yours, a company of someone else's being fetched is not this row's business
  const mine = v.working !== null && v.cells.some(c => c.ticker === v.working)
  const fetching = v.working !== null && (scope === 'everyone' || mine)
  const busy = fetching || waiting > 0
  return {
    id: v.id,
    label: v.label,
    about: `${v.about}. Runs ${CADENCE[v.cadence]}.`,
    status: fetching ? (v.working ? `Fetching ${v.working}` : 'Running') : waiting > 0 ? `${waiting} waiting` : tally.lastAt ? whenBlock(tally.lastAt) : 'Not yet',
    busy,
    spinning: fetching,
    failures: tally.failed > 0 ? failures.map(f => ({ key: f.ticker, label: f.ticker || 'Job', error: f.error })) : [],
    ...(scope === 'yours' ? { marks: v.cells.map(c => ({ key: c.ticker, title: c.ticker, state: c.state })) } : { share: tally }),
    run: {
      label: `Fetch ${v.label} now`,
      title: canSync ? `Fetch ${v.label.toLowerCase()} now, for ${scope === 'yours' ? 'your businesses' : 'the whole market'}` : 'Fetching needs the desktop app',
      disabled: !canSync || !v.available || busy,
      onClick: onRun,
    },
  }
}

function F9SyncSheetBlock({ engine, snap, anchor, account, tab, onTab, onClose }: {
  engine: F9SyncEngineBlock
  snap: F9SyncSnapshotBlock
  anchor: DOMRect
  account?: F9SyncAccountBlock
  tab: SheetTabBlock
  onTab: (tab: SheetTabBlock) => void
  onClose: () => void
}) {
  const head = headlineBlock(snap)
  const scope: F9SyncScopeBlock = tab === 'everyone' ? 'everyone' : 'yours'
  const rows = snap.datasets.filter(d => d.id !== 'webull-account' && (scope === 'yours' ? d.yours.total > 0 : d.everyone.total > d.yours.total))
  const webull = snap.datasets.find(d => d.id === 'webull-account')
  const webullFailure = webull?.failures[0] ?? null
  const webullBusy = Boolean(webull && (webull.working !== null || webull.waiting > 0))
  const labelOf = (id: string) => snap.datasets.find(d => d.id === id)?.label ?? id
  // What came in, one entry per company (newest first), each with its kinds of data in the panel's order.
  // My businesses lists only yours; Whole market lists everything, yours included.
  const order = new Map(snap.datasets.map((d, i) => [d.id, i]))
  const byCompany = new Map<string, { at: string; events: typeof snap.recent }>()
  for (const e of snap.recent) {
    if (scope === 'yours' && !e.yours) continue
    const group = byCompany.get(e.ticker) ?? { at: e.at, events: [] }
    // Newest first: a later result for the same kind of data replaces the earlier one
    if (!group.events.some(x => x.dataset === e.dataset)) group.events.push(e)
    byCompany.set(e.ticker, group)
  }
  const wordBlock = (e: (typeof snap.recent)[number]) =>
    e.state === 'failed' ? e.detail ?? 'Failed' : e.state === 'retrying' ? `Will try again${e.detail ? `: ${e.detail}` : ''}`
      : e.detail ?? (e.state === 'not-covered' ? 'Not covered' : e.state === 'no-new' ? 'Nothing new' : 'Saved')
  const recent: SyncRecentGroupBlock[] = [...byCompany.entries()].slice(0, 30).map(([ticker, g]) => ({
    key: ticker,
    label: ticker || 'Value Line back issues',
    at: g.at,
    lines: [...g.events].sort((a, b) => (order.get(a.dataset) ?? 99) - (order.get(b.dataset) ?? 99))
      .map(e => ({ key: e.dataset, label: labelOf(e.dataset), text: wordBlock(e), ...(e.state === 'failed' ? { tone: 'bad' as const } : e.state === 'retrying' ? { tone: 'warn' as const } : {}) })),
  }))
  const tabs: Array<WorkspaceSegmentedOptionBlock<SheetTabBlock>> = [
    { value: 'yours', label: 'My businesses', count: snap.companies.yours },
    { value: 'everyone', label: 'Whole market', count: snap.companies.everyone },
    ...(account ? [{
      value: 'account' as const,
      label: 'Webull account',
      ...(account.warnings > 0 ? { count: account.warnings, countTone: 'warn' as const } : {}),
    }] : []),
  ]
  return (
    <SyncPanelBlock
      anchor={anchor}
      onClose={onClose}
      tone={head.tone}
      headline={head.text}
      sub={head.sub}
      progress={snap.run ? (snap.run.total > 0 ? snap.run.done / snap.run.total : 0) : null}
      stop={{ title: 'End this sync after the companies being fetched; the rest stays due', onClick: () => engine.stop() }}
      tabs={{ label: 'What to sync', options: tabs, value: tab, onChange: value => onTab(value as SheetTabBlock) }}
      action={tab === 'account' ? undefined : {
        label: scope === 'yours' ? 'Sync my businesses' : 'Sync the whole market',
        title: scope === 'yours' ? 'What is due or failed for your businesses, and a fresh quote' : 'What is due or failed for every watched company, yours included',
        disabled: !snap.canSync,
        onClick: () => { void engine.syncNow(scope) },
      }}
      rows={rows.map(v => datasetRowBlock(v, scope, snap.canSync, () => { void engine.sync({ scope, mode: 'force', datasets: [v.id] }) }))}
      notices={snap.notices}
      recent={{ heading: snap.run ? 'Coming in' : 'Last came in', empty: 'Nothing yet. Each company shows here, with what was saved for it.', groups: recent }}
    >
      {tab === 'account' && account ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <div className="mb-3 flex items-start gap-3">
            <div className="min-w-0 flex-1 text-label leading-snug">
              <p className="text-foreground/80">
                {webullBusy ? 'Pulling from Webull…' : account.fetchedAt ? `Positions last pulled from Webull ${whenBlock(account.fetchedAt)}.` : 'Positions have not been pulled from Webull yet.'}
              </p>
              <p className="text-muted-foreground">Pulled every six hours in the background, and when Overall Positions opens after half an hour. It never asks Webull to sign in again on its own.</p>
              {webullFailure && !webullBusy && <p className="mt-1 text-destructive">{webullFailure.error}</p>}
            </div>
            <button
              type="button"
              disabled={!webull?.available || webullBusy}
              onClick={() => { void engine.sync({ scope: 'everyone', mode: 'force', datasets: ['webull-account'] }) }}
              title="Pull positions and balances now. If the sign-in has run out, Webull sends a prompt to your phone."
              className={cn(ACTION, 'inline-flex shrink-0 items-center gap-1 px-2 py-1 text-label font-medium')}
            >
              <RefreshCw className={cn('h-3 w-3', webullBusy && 'animate-spin motion-reduce:animate-none')} />Pull from Webull
            </button>
          </div>
          {account.details}
          <WebullApiAccessCheckBlock />
        </div>
      ) : undefined}
    </SyncPanelBlock>
  )
}

export function F9SyncLineBlock({ account }: { account?: F9SyncAccountBlock }) {
  const { engine, snap } = useF9SyncBlock()
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<SheetTabBlock>('yours')
  useEffect(() => {
    const onOpen = (e: Event) => {
      setTab((e as CustomEvent<SheetTabBlock>).detail ?? 'yours')
      setOpen(true)
    }
    window.addEventListener(OPEN_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_EVENT, onOpen)
  }, [])
  if (!engine || !snap?.ready || snap.datasets.length === 0) return null
  const head = headlineBlock(snap)
  const share = snap.run && snap.run.total > 0 ? snap.run.done / snap.run.total : 0
  return (
    <SyncLineBlock
      tone={head.tone}
      // When yours last synced, when all is well; otherwise what needs a look. Webull's warnings live in the sheet's tab.
      text={lineTextBlock(head)}
      title={`${head.sub}. Open for every kind of data.`}
      share={snap.run ? share : null}
      open={open}
      onOpenChange={setOpen}
      action={{
        label: 'Sync mine',
        title: snap.canSync ? `Bring your ${snap.companies.yours} businesses up to date, with a fresh quote and your Webull positions. The whole market is in the sheet.` : 'Fetching needs the desktop app',
        disabled: !snap.canSync || (Boolean(snap.run) && snap.left.yours > 0),
        spinning: Boolean(snap.run) && snap.left.yours > 0,
        onClick: () => { void engine.syncNow('yours') },
      }}
      sheet={(anchor, close) => <F9SyncSheetBlock engine={engine} snap={snap} anchor={anchor} account={account} tab={tab} onTab={setTab} onClose={close} />}
    />
  )
}
