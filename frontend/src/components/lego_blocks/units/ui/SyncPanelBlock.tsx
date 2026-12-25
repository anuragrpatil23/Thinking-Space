// The sheet a sync line opens (SyncLineBlock), for anything that fetches data on its own: a
// heading that says how things stand, optional tabs, one row per kind of data (when it last
// came in, what failed, a button to fetch it now, and one mark per thing it covers or a bar
// when there are too many), and beside them what last came in. It is given plain data and
// knows nothing of what is fetched; SyncEngineLineBlock fills it in from a sync engine.
import { useState, type ReactNode } from 'react'
import { ChevronRight, Square } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { cn } from '@/lib/utils'
import { WorkspaceSegmentedBlock, type WorkspaceSegmentedOptionBlock } from './WorkspacePartsBlock'
import { SYNC_INK, SYNC_TONE_DOT, SyncSheetFrameBlock, syncWhenBlock, type SyncToneBlock } from './SyncSheetPartsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { SpinnerBlock } from '@/components/lego_blocks/units/ui/SpinnerBlock'

export type SyncMarkStateBlock = 'fresh' | 'due' | 'never' | 'failed' | 'waiting' | 'working'
/** One thing a kind of data covers (a company, a feed), and where it stands. */
export interface SyncMarkBlock { key: string; title: string; state: SyncMarkStateBlock }
/** Where many things stand, as shares of one bar. */
export interface SyncShareBlock { fresh: number; failed: number; total: number }
/** `raw`: what the source sent, word for word; shown on hover. */
export interface SyncFailureBlock { key: string; label: string; error: string; raw?: string }
export interface SyncButtonBlock { label: string; title: string; disabled: boolean; onClick: () => void }

/** One kind of data. */
export interface SyncRowBlock {
  id: string
  label: string
  /** What it is and how often it runs: the label's tooltip */
  about?: string
  /** A time ("5:12 PM"), or what is happening ("Fetching AAPL", "3 waiting") */
  status: string
  busy: boolean
  spinning: boolean
  failures?: SyncFailureBlock[]
  /** A mark each, when there are few enough to tell apart; else `share` */
  marks?: SyncMarkBlock[]
  share?: SyncShareBlock
  /** What the source has nothing for, in one quiet line ("Not at Webull: ACME"), and the way to ask again */
  nothing?: { text: string; title?: string; again: SyncButtonBlock }
  /** Fetch this one now; its `label` is read out, the button shows an icon */
  run?: SyncButtonBlock
}

/** What several sources have nothing for, said once under all the rows; it opens to the sources' names. */
export interface SyncNowhereBlock { key: string; text: string; sources: string[]; again: SyncButtonBlock }

export interface SyncRecentGroupBlock {
  key: string
  label: string
  /** ISO time */
  at: string
  lines: Array<{ key: string; label: string; text: string; tone?: 'bad' | 'warn' }>
}

const MARK: Record<SyncMarkStateBlock, string> = {
  fresh: 'bg-foreground/80',
  due: 'bg-muted-foreground/40',
  never: 'bg-border',
  failed: 'bg-destructive-vivid',
  waiting: 'bg-info-vivid/50',
  working: 'bg-tone-blue animate-pulse motion-reduce:animate-none',
}
const MARK_WORD: Record<SyncMarkStateBlock, string> = { fresh: 'up to date', due: 'due', never: 'not fetched yet', failed: 'failed', waiting: 'waiting', working: 'fetching now' }

function SyncMarksBlock({ marks }: { marks: SyncMarkBlock[] }) {
  return (
    <div className="mt-1.5 flex flex-wrap gap-[2px]" role="img" aria-label={`${marks.filter(m => m.state === 'fresh').length} of ${marks.length} up to date`}>
      {marks.map(m => <span key={m.key} role="img" aria-label={`${m.title}: ${MARK_WORD[m.state]}`} title={`${m.title}: ${MARK_WORD[m.state]}`} className={cn('h-[9px] w-[5px] rounded-[1.5px]', MARK[m.state])} />)}
    </div>
  )
}

function SyncShareBarBlock({ share }: { share: SyncShareBlock }) {
  const pct = (n: number) => `${share.total > 0 ? (n / share.total) * 100 : 0}%`
  return (
    <div className="mt-1.5 flex h-[5px] overflow-hidden rounded-full bg-border" role="img" aria-label={`${share.fresh} of ${share.total} up to date`}>
      <span className="bg-foreground/80" style={{ width: pct(share.fresh) }} />
      <span className="bg-destructive-vivid" style={{ width: pct(share.failed) }} />
    </div>
  )
}

function SyncRowViewBlock({ row }: { row: SyncRowBlock }) {
  const [open, setOpen] = useState(false)
  const failures = row.failures ?? []
  return (
    <div className="group -mx-2 rounded-lg px-2 py-2 hover:bg-muted-foreground/[0.06]">
      <div className="flex items-baseline gap-2">
        <p className="min-w-0 flex-1 truncate text-body text-foreground" title={row.about}>{row.label}</p>
        {failures.length > 0 && !row.busy && (
          <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className="inline-flex shrink-0 items-center text-caption text-destructive hover:underline focus:outline-none focus-visible:underline">
            {failures.length} failed<ChevronRight className={cn('h-3 w-3 transition-transform', open && 'rotate-90')} />
          </button>
        )}
        <span className={cn('shrink-0 text-caption tabular-nums', row.busy ? SYNC_INK : 'text-muted-foreground')}>{row.status}</span>
        {row.run && (
          <Button
            type="button"
            square
            size="sm"
            onClick={row.run.onClick}
            disabled={row.run.disabled}
            aria-label={row.run.label}
            title={row.run.title}
            className="-my-1.5 self-center opacity-60 focus-visible:opacity-100 group-hover:opacity-100"
          >
            <SpinnerBlock icon={APP_ICONS.refresh} turning={Boolean(row.spinning)} />
          </Button>
        )}
      </div>
      {row.marks && row.marks.length > 0 ? <SyncMarksBlock marks={row.marks} /> : row.share && row.share.total > 1 && <SyncShareBarBlock share={row.share} />}
      {row.nothing && (
        <p className="mt-1 text-caption text-muted-foreground" title={row.nothing.title}>
          {row.nothing.text} <Button variant="link" size="sm" title={row.nothing.again.title} disabled={row.nothing.again.disabled} onClick={row.nothing.again.onClick}>{row.nothing.again.label}</Button>
        </p>
      )}
      {open && failures.length > 0 && (
        <ul className="mt-2 space-y-1 border-l border-destructive-vivid/40 pl-2.5">
          {failures.map(f => (
            <li key={f.key} className="flex gap-2 text-caption leading-snug">
              <span className="min-w-12 max-w-[40%] shrink-0 truncate font-medium text-foreground/90">{f.label}</span>
              <span title={f.raw} className="min-w-0 flex-1 break-words text-muted-foreground">{f.error}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function SyncNowhereLineBlock({ line }: { line: SyncNowhereBlock }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="mt-1 text-caption text-muted-foreground">
      <div className="flex items-baseline gap-2">
        <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className="min-w-0 break-words text-left hover:text-foreground focus:outline-none focus-visible:underline">
          {line.text}<ChevronRight aria-hidden className={cn('ml-0.5 inline h-3 w-3 transition-transform', open && 'rotate-90')} />
        </button>
        <Button variant="link" size="sm" title={line.again.title} disabled={line.again.disabled} onClick={line.again.onClick}>{line.again.label}</Button>
      </div>
      {open && <p className="border-l border-border pl-2.5 leading-snug">{line.sources.join(', ')}</p>}
    </div>
  )
}

export function SyncPanelBlock({ anchor, onClose, label = 'Sync', tone, headline, sub, progress, stop, tabs, action, rows = [], nowhere = [], notices = [], recent, children }: {
  /** From SyncLineBlock's `sheet` */
  anchor: Element
  onClose: () => void
  label?: string
  tone: SyncToneBlock
  headline: string
  sub: string
  /** 0..1 of the run so far, along the heading's lower edge; null when nothing runs */
  progress: number | null
  /** Shown while something runs */
  stop?: { title: string; onClick: () => void }
  tabs?: { label: string; options: Array<WorkspaceSegmentedOptionBlock<string>>; value: string; onChange: (value: string) => void }
  /** The one button beside the tabs: sync everything due */
  action?: SyncButtonBlock
  rows?: SyncRowBlock[]
  nowhere?: SyncNowhereBlock[]
  notices?: string[]
  recent?: { heading: string; empty: string; groups: SyncRecentGroupBlock[] }
  /** In place of the rows and what came in (a tab of its own, such as an account's details) */
  children?: ReactNode
}) {
  return (
    <SyncSheetFrameBlock anchor={anchor} label={label} onClose={onClose}>
      <div className="relative px-5 pb-3 pt-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-section font-semibold text-foreground">
              <span className={cn('h-2 w-2 shrink-0 rounded-full', SYNC_TONE_DOT[tone])} />{headline}
            </p>
            <p className="mt-0.5 truncate pl-4 text-label tabular-nums text-muted-foreground">{sub}</p>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            {stop && progress !== null && (
              <Button type="button" variant="outline" size="sm" onClick={stop.onClick} title={stop.title}>
                <Square className="fill-current" />Stop
              </Button>
            )}
            <IconButtonBlock size="sm" icon={APP_ICONS.close} label="Close" onClick={onClose} />
          </div>
        </div>
        {(tabs || action) && (
          <div className="mt-3 flex items-center gap-2">
            {tabs && <WorkspaceSegmentedBlock ariaLabel={tabs.label} options={tabs.options} value={tabs.value} onChange={tabs.onChange} />}
            {action && (
              <Button type="button" variant="outline" size="sm" className="ml-auto" disabled={action.disabled} onClick={action.onClick} title={action.title}>
                {action.label}
              </Button>
            )}
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-px bg-border">
          {progress !== null && <div className="h-full bg-tone-blue transition-[width] duration-300" style={{ width: `${Math.round(progress * 100)}%` }} />}
        </div>
      </div>

      {children ?? (
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
            {rows.map(row => <SyncRowViewBlock key={row.id} row={row} />)}
            {nowhere.map(line => <SyncNowhereLineBlock key={line.key} line={line} />)}
            {notices.map(n => <p key={n} className="mt-2 rounded-lg bg-warning-vivid/10 px-2.5 py-1.5 text-caption leading-snug text-warning-strong">{n}</p>)}
          </div>
          {recent && (
            <div className="min-h-0 shrink-0 overflow-y-auto border-t border-border px-5 py-3 md:w-[340px] md:border-l md:border-t-0">
              <p className="mb-1.5 text-label font-medium text-foreground/80">{recent.heading}</p>
              {recent.groups.length === 0 && <p className="text-label leading-snug text-muted-foreground">{recent.empty}</p>}
              <ul className="divide-y divide-border/70">
                {recent.groups.map(g => (
                  <li key={g.key} className="py-2 first:pt-0.5">
                    <p className="flex items-baseline justify-between gap-2">
                      <span className="text-body font-semibold text-foreground">{g.label}</span>
                      <span className="shrink-0 text-caption tabular-nums text-muted-foreground">{syncWhenBlock(g.at)}</span>
                    </p>
                    <dl className="mt-0.5 space-y-0.5">
                      {g.lines.map(l => (
                        <div key={l.key} className="flex items-baseline gap-2 text-caption leading-snug">
                          <dt className="w-[104px] shrink-0 truncate text-muted-foreground" title={l.label}>{l.label}</dt>
                          <dd className={cn('min-w-0 flex-1 break-words', l.tone === 'bad' ? 'text-destructive' : l.tone === 'warn' ? 'text-warning' : 'text-foreground/80')}>{l.text}</dd>
                        </div>
                      ))}
                    </dl>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </SyncSheetFrameBlock>
  )
}
