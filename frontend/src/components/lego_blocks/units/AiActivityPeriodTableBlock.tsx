import { SITTING_TITLE_BLOCK } from '@/services/lego_blocks/units/aiActivitySittingCountBlock'
import { PRESS_BY_KEYS_BLOCK } from '@/services/lego_blocks/units/keyPressBlock'
import { HoldActionsBlock } from '@/components/lego_blocks/units/ui/HoldActionsBlock'
import { Fragment, useMemo, useState } from 'react'
import { getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import ContextMenuBlock from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { ProjectColorNameBlock } from '@/components/lego_blocks/units/ui/ProjectColorMarkBlock'
import { cn } from '@/lib/utils'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import {
  fmtDurationMsBlock,
  mergedDurationMsBlock,
  periodKeyOfBlock,
  projectDigestBlock,
  type AggregateGranularity,
  type AggregatePeriodRow,
} from '@/services/lego_blocks/units/aiActivityStatsBlock'
import { AT_LIST_PRICES_TITLE_BLOCK, formatTokens, formatUsd } from '@/services/lego_blocks/units/aiPriceTableBlock'
import { chartPartsBlock } from '@/services/lego_blocks/units/chartPaletteBlock'
import { projectLabelBlock } from '@/services/lego_blocks/units/projectRegistryBlock'
import { formatTabCountBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { wakingDayBlock } from '@/services/lego_blocks/units/wakingDayBlock'

/**
 * A cost cell that admits what it doesn't know. `costUsd` covers only the
 * sessions we have a published rate for, so:
 *   no tokens at all      -> "—"
 *   tokens, none priced   -> "unpriced"
 *   tokens, some priced   -> "~$12.30+"  (a floor, hence the +)
 * Rendering a bare "~$12.30" over a partly-unpriced row would understate it
 * with no signal, which is the failure this whole area was fixed for.
 */
function fmtCostCell(costUsd: number, unpricedSessions: number, hasTokens: boolean): string {
  if (!hasTokens) return '—'
  if (unpricedSessions > 0 && costUsd === 0) return 'unpriced'
  return `~${formatUsd(costUsd)}${unpricedSessions > 0 ? '+' : ''}`
}

/** Tooltip for anything showing a dollar figure. It is not an amount charged. */
const COST_CELL_TITLE = `${AT_LIST_PRICES_TITLE_BLOCK} A "+" means some sittings had no published rate and are missing from the figure.`

/** The periods as a Markdown table, with the columns on screen: tokens and cost only when one of them has any. */
function periodsMarkdown(rows: AggregatePeriodRow[]): string {
  const withTokens = rows.some(r => r.hasTokens)
  const header = ['Period', 'Pieces of work', 'Sittings', 'Messages', 'Time']
  if (withTokens) header.push('Tok in', 'Tok out', 'At list prices')
  const lines = [
    `| ${header.join(' | ')} |`,
    `| ${header.map(() => '---').join(' | ')} |`,
  ]
  for (const r of rows) {
    const cells = [
      r.label,
      String(r.chains),
      String(r.sittings),
      String(r.msgs),
      fmtDurationMsBlock(r.durationMs),
    ]
    if (withTokens) {
      cells.push(
        r.hasTokens ? String(r.inputTokens) : '—',
        r.hasTokens ? String(r.outputTokens) : '—',
        fmtCostCell(r.costUsd, r.unpricedSessions, r.hasTokens),
      )
    }
    lines.push(`| ${cells.join(' | ')} |`)
  }
  return lines.join('\n')
}

type PeriodFigures = Pick<AggregatePeriodRow,
  'chains' | 'sittings' | 'msgs' | 'durationMs' | 'inputTokens' | 'outputTokens' | 'costUsd' | 'unpricedSessions' | 'hasTokens'>

/** Every period together. Time is merged over all the chains and not added up by period: two at once, or one over the edge of a period, count once. */
function totalOf(rows: AggregatePeriodRow[], chains: ActivityChain[]): PeriodFigures {
  const sum = (key: Exclude<keyof PeriodFigures, 'hasTokens'>) => rows.reduce((total, row) => total + row[key], 0)
  return {
    chains: sum('chains'),
    sittings: sum('sittings'),
    msgs: sum('msgs'),
    durationMs: mergedDurationMsBlock(chains),
    inputTokens: sum('inputTokens'),
    outputTokens: sum('outputTokens'),
    costUsd: sum('costUsd'),
    unpricedSessions: sum('unpricedSessions'),
    hasTokens: rows.some(row => row.hasTokens),
  }
}

/** One row a period, the latest state of each. A press on a row opens what was worked on in it; a right click copies. */
export default function AiActivityPeriodTableBlock({ chains, rows, granularity, currentPeriodKey, filterProject, isDark, expandedKey, onExpand, onCopied, onSelectRange }: {
  chains: ActivityChain[]
  /** `chains` by period (aggregateChainsByPeriodBlock). */
  rows: AggregatePeriodRow[]
  granularity: AggregateGranularity
  /** The period today is in. */
  currentPeriodKey: string
  /** Colours the bars. */
  filterProject: string | null
  isDark: boolean
  /** The period that is open below its row. */
  expandedKey: string | null
  onExpand: (key: string | null) => void
  onCopied: () => void
  onSelectRange?: (range: { startIso: string; endIso: string }) => void
}) {
  const barColor = filterProject ? getProjectColor(filterProject, isDark).stroke : chartPartsBlock(isDark).strong
  const [rowMenu, setRowMenu] = useState<{ row: AggregatePeriodRow; x: number; y: number } | null>(null)

  const copyRows = async (which: AggregatePeriodRow[]) => {
    setRowMenu(null)
    try {
      await navigator.clipboard.writeText(periodsMarkdown(which))
      onCopied()
    } catch {
      // Clipboard can be denied (permissions, insecure context) — fail quietly.
    }
  }

  const expandedDigest = useMemo(() => (
    expandedKey
      ? projectDigestBlock(chains.filter(c => periodKeyOfBlock(wakingDayBlock(c.startedIso), granularity) === expandedKey))
      : null
  ), [chains, expandedKey, granularity])

  const maxDurationMs = useMemo(
    () => rows.reduce((m, r) => (r.durationMs > m ? r.durationMs : m), 0),
    [rows],
  )

  const totals = useMemo(() => totalOf(rows, chains), [rows, chains])
  const anyTokens = rows.some(r => r.hasTokens)

  return (
    <>
      <div className="overflow-x-auto rounded-lg border border-border/40 bg-card/40">
        {/* min-width keeps the fixed columns from collapsing/clipping in a
            narrow container (e.g. the docked graph panel) — it scrolls
            horizontally instead; at full width w-full just fills. */}
        <table className="w-full min-w-[440px] text-label leading-4" style={{ tableLayout: 'fixed' }}>
          <colgroup>
            <col style={{ width: '130px' }} />
            <col />
            <col style={{ width: '70px' }} />
            <col style={{ width: '76px' }} />
            <col style={{ width: '82px' }} />
            <col style={{ width: '80px' }} />
            {anyTokens && <col style={{ width: '80px' }} />}
            {anyTokens && <col style={{ width: '86px' }} />}
            {anyTokens && <col style={{ width: '70px' }} />}
          </colgroup>
          <PeriodHead withTokens={anyTokens} />
          <tbody>
            {rows.map(row => (
              <Fragment key={row.key}>
                <PeriodRow
                  row={row}
                  withTokens={anyTokens}
                  isCurrent={row.key === currentPeriodKey}
                  isExpanded={expandedKey === row.key}
                  barShare={maxDurationMs > 0 ? Math.max(2, (row.durationMs / maxDurationMs) * 100) : 0}
                  barColor={barColor}
                  onPress={() => onExpand(expandedKey === row.key ? null : row.key)}
                  onMenu={at => setRowMenu({ row, ...at })}
                />
                {expandedKey === row.key && expandedDigest && (
                  <tr className="border-b border-border/20 bg-foreground/[0.02]">
                    <td colSpan={anyTokens ? 9 : 6} className="px-3 py-2" style={{ width: 0, maxWidth: 0 }}>
                      <PeriodDigest
                        digest={expandedDigest}
                        isDark={isDark}
                        onDrill={onSelectRange && (() => onSelectRange({ startIso: row.startIso, endIso: row.endIso }))}
                      />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-border/40 bg-muted/20 font-medium">
              <td className="whitespace-nowrap px-3 py-1.5 text-caption text-muted-foreground">
                Total
              </td>
              <td className="px-2 py-1.5" />
              <Figures of={totals} withTokens={anyTokens} isTotal timeTitle="Interval-merged across all of it: two at once count once" />
            </tr>
          </tfoot>
        </table>
      </div>
      {rowMenu && (
        <ContextMenuBlock
          position={{ x: rowMenu.x, y: rowMenu.y }}
          onClose={() => setRowMenu(null)}
          entries={[
            {
              key: 'copy-period',
              label: `Copy ${rowMenu.row.label} as Markdown`,
              onClick: () => { void copyRows([rowMenu.row]) },
            },
            {
              key: 'copy-table',
              label: 'Copy totals table as Markdown',
              onClick: () => { void copyRows(rows) },
            },
          ]}
        />
      )}
    </>
  )
}

function PeriodHead({ withTokens }: { withTokens: boolean }) {
  const number = 'px-2 py-1.5 text-right font-medium'
  return (
    <thead>
      <tr className="border-b border-border/30 text-left text-caption text-muted-foreground">
        <th className="px-3 py-1.5 font-medium">Period</th>
        <th className="px-2 py-1.5 font-medium" aria-label="Relative volume" />
        <th className={number} title="Sittings that went on from one another count as one piece of work">Pieces of work</th>
        <th className={number} title={SITTING_TITLE_BLOCK}>Sittings</th>
        <th className={number}>Messages</th>
        <th className={number}>Time</th>
        {withTokens && (
          <>
            <th className={number} title="New (fresh) input tokens; reused (cached) ones are left out">Tokens in</th>
            <th className={number} title="Output tokens">Tokens out</th>
            <th className="px-3 py-1.5 text-right font-medium" title={COST_CELL_TITLE}>At list prices</th>
          </>
        )}
      </tr>
    </thead>
  )
}

function PeriodRow({ row, withTokens, isCurrent, isExpanded, barShare, barColor, onPress, onMenu }: {
  row: AggregatePeriodRow
  withTokens: boolean
  isCurrent: boolean
  isExpanded: boolean
  /** Its time against the longest period's, in percent. */
  barShare: number
  barColor: string
  onPress: () => void
  onMenu: (at: { x: number; y: number }) => void
}) {
  const isPartial = row.chainsWithDuration < row.chains
  return (
    <tr
      className={cn(
        'border-b border-border/20 transition-colors last:border-0 [@media(pointer:coarse)]:h-11',
        'hover:bg-foreground/[0.04]',
        isExpanded && 'bg-foreground/[0.04]',
        isCurrent && 'bg-foreground/[0.06] ring-1 ring-inset ring-foreground/25',
      )}
      onClick={onPress}
      onContextMenu={(event) => {
        event.preventDefault()
        // A canvas this may lie on has a menu of its own, which would open over this one.
        event.stopPropagation()
        onMenu({ x: event.clientX, y: event.clientY })
      }}
      title={isCurrent ? 'Current period' : 'Click for a summary of this period'}
    >
      <td className="whitespace-nowrap px-3 py-1.5 text-foreground/85">
        <HoldActionsBlock of={row.label} className="-my-1 mr-1 align-middle" />
        <span {...PRESS_BY_KEYS_BLOCK} aria-expanded={isExpanded}>{row.label}</span>
        {isCurrent && <span className="sr-only">, </span>}{isCurrent && <span className="ml-1.5 text-micro text-muted-foreground">Now</span>}
      </td>
      <td className="px-2 py-1.5">
        <div className="h-[6px] w-full overflow-hidden rounded-full bg-muted/30">
          <div className="h-full rounded-full transition-all" style={{ width: `${barShare}%`, background: barColor, opacity: 0.55 }} />
        </div>
      </td>
      <Figures
        of={row}
        withTokens={withTokens}
        isPartial={isPartial}
        timeTitle={isPartial
          ? `Only ${row.chainsWithDuration} of ${row.chains} pieces of work have a time. The rest exist only as notes in your folder (no timestamps or tokens), so this period undercounts.`
          : undefined}
      />
    </tr>
  )
}

/** The number cells of a period, or of the total below them. */
function Figures({ of, withTokens, isTotal = false, isPartial = false, timeTitle }: {
  of: PeriodFigures
  withTokens: boolean
  isTotal?: boolean
  /** Some of it has no time: marked, since the time then says too little. */
  isPartial?: boolean
  timeTitle?: string
}) {
  const cell = 'whitespace-nowrap px-2 py-1.5 text-right tabular-nums'
  const quiet = cn(cell, isTotal ? 'text-foreground/85' : 'text-foreground/70')
  const main = cn(cell, isTotal ? 'text-foreground/85' : 'text-foreground/80')
  return (
    <>
      <td className={quiet}>{of.chains}</td>
      <td className={quiet}>{of.sittings}</td>
      <td className={main}>{of.msgs.toLocaleString()}</td>
      <td className={main} title={timeTitle}>
        {fmtDurationMsBlock(of.durationMs)}
        {isPartial && <span className="ml-0.5 text-warning-vivid/80">*</span>}
      </td>
      {withTokens && (
        <>
          <td className={quiet}>{of.hasTokens ? formatTokens(of.inputTokens) : '—'}</td>
          <td className={quiet}>{of.hasTokens ? formatTokens(of.outputTokens) : '—'}</td>
          <td className={cn('whitespace-nowrap px-3 py-1.5 text-right tabular-nums', isTotal ? 'text-foreground/85' : 'text-foreground/70')} title={COST_CELL_TITLE}>
            {fmtCostCell(of.costUsd, of.unpricedSessions, of.hasTokens)}
          </td>
        </>
      )}
    </>
  )
}

/** What was worked on in one period, project by project. */
function PeriodDigest({ digest, isDark, onDrill }: {
  digest: ReturnType<typeof projectDigestBlock>
  isDark: boolean
  /** Shows the period's sessions. */
  onDrill?: () => void
}) {
  if (digest.length === 0) {
    return <span className="text-caption text-muted-foreground">No project activity in this period.</span>
  }
  return (
    <div className="space-y-2">
      {digest.map(d => {
        const color = getProjectColor(d.project, isDark)
        return (
          <div key={d.project} className="space-y-0.5">
            <div className="flex items-baseline gap-2 text-caption">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ background: color.stroke }}
                />
                <ProjectColorNameBlock project={d.project}>{projectLabelBlock(d.project)}</ProjectColorNameBlock>
              </span>
              <span className="tabular-nums text-foreground/70">
                {fmtDurationMsBlock(d.durationMs)}
              </span>
              <span className="tabular-nums text-muted-foreground">
                {formatTabCountBlock(d.chains, 'piece of work', 'pieces of work')} ·{' '}
                {formatTabCountBlock(d.msgs, 'message')}
              </span>
            </div>
            {d.topics.length > 0 && (
              <ul className="space-y-0.5 pl-3.5 text-caption text-muted-foreground">
                {d.topics.map((t, i) => (
                  <li key={i} className="truncate" title={t}>
                    · {t}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      })}
      {onDrill && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={e => {
            e.stopPropagation()
            onDrill()
          }}
        >
          Drill into this period
        </Button>
      )}
    </div>
  )
}
