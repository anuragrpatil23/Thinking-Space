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
import { COST_BASIS_LABEL, formatTokens, formatUsd } from '@/services/lego_blocks/units/aiPriceTableBlock'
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
const COST_CELL_TITLE = `${COST_BASIS_LABEL} — what these tokens would have cost at public API rates. Subscription plans meter against usage limits instead, so this is not an amount charged. A "+" means some sessions had no published rate and are missing from the figure.`

/** The periods as a Markdown table, with the columns on screen: tokens and cost only when one of them has any. */
function periodsMarkdown(rows: AggregatePeriodRow[]): string {
  const withTokens = rows.some(r => r.hasTokens)
  const header = ['Period', 'Chains', 'Sessions', 'Messages', 'Time']
  if (withTokens) header.push('Tok in', 'Tok out', 'At list')
  const lines = [
    `| ${header.join(' | ')} |`,
    `| ${header.map(() => '---').join(' | ')} |`,
  ]
  for (const r of rows) {
    const cells = [
      r.label,
      String(r.chains),
      String(r.sessions),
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

  // Grand totals across every period. Duration is interval-merged over ALL
  // chains (not a sum of per-period durations) so overlapping chains that
  // straddle a period boundary aren't double-counted.
  const totals = useMemo(() => {
    let chainCount = 0
    let sessions = 0
    let msgs = 0
    let inputTokens = 0
    let outputTokens = 0
    let costUsd = 0
    let unpricedSessions = 0
    let hasTokens = false
    for (const r of rows) {
      chainCount += r.chains
      sessions += r.sessions
      msgs += r.msgs
      inputTokens += r.inputTokens
      outputTokens += r.outputTokens
      costUsd += r.costUsd
      unpricedSessions += r.unpricedSessions
      if (r.hasTokens) hasTokens = true
    }
    return {
      chains: chainCount,
      sessions,
      msgs,
      durationMs: mergedDurationMsBlock(chains),
      inputTokens,
      outputTokens,
      costUsd,
      unpricedSessions,
      hasTokens,
    }
  }, [rows, chains])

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
          <thead>
            <tr className="border-b border-border/30 text-left text-caption text-muted-foreground">
              <th className="px-3 py-1.5 font-medium">Period</th>
              <th className="px-2 py-1.5 font-medium" aria-label="Relative volume" />
              <th className="px-2 py-1.5 text-right font-medium">Chains</th>
              <th className="px-2 py-1.5 text-right font-medium">Sessions</th>
              <th className="px-2 py-1.5 text-right font-medium">Messages</th>
              <th className="px-2 py-1.5 text-right font-medium">Time</th>
              {anyTokens && (
                <th
                  className="px-2 py-1.5 text-right font-medium"
                  title="Fresh input tokens — cache reads/writes excluded"
                >
                  Tokens in
                </th>
              )}
              {anyTokens && (
                <th className="px-2 py-1.5 text-right font-medium" title="Output tokens">
                  Tokens out
                </th>
              )}
              {anyTokens && (
                <th className="px-3 py-1.5 text-right font-medium" title={COST_CELL_TITLE}>
                  At list
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <Fragment key={r.key}>
              <tr
                className={cn(
                  'border-b border-border/20 transition-colors last:border-0',
                  'hover:bg-foreground/[0.04]',
                  expandedKey === r.key && 'bg-foreground/[0.04]',
                  r.key === currentPeriodKey && 'bg-foreground/[0.06] ring-1 ring-inset ring-foreground/25',
                )}
                onClick={() => onExpand(expandedKey === r.key ? null : r.key)}
                onContextMenu={e => {
                  e.preventDefault()
                  // The canvas surface this panel can sit on has its own
                  // onContextMenu; without stopping here it opens on top.
                  e.stopPropagation()
                  setRowMenu({ row: r, x: e.clientX, y: e.clientY })
                }}
                title={r.key === currentPeriodKey ? 'Current period' : 'Click for a summary of this period'}
              >
                <td className="whitespace-nowrap px-3 py-1.5 text-foreground/85">
                  {r.label}
                  {r.key === currentPeriodKey && (
                    <span className="ml-1.5 text-micro text-foreground/60">Now</span>
                  )}
                </td>
                <td className="px-2 py-1.5">
                  <div className="h-[6px] w-full overflow-hidden rounded-full bg-muted/30">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${maxDurationMs > 0 ? Math.max(2, (r.durationMs / maxDurationMs) * 100) : 0}%`,
                        background: barColor,
                        opacity: 0.55,
                      }}
                    />
                  </div>
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-foreground/70">
                  {r.chains}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-foreground/70">
                  {r.sessions}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-foreground/80">
                  {r.msgs.toLocaleString()}
                </td>
                <td
                  className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-foreground/80"
                  title={
                    r.chainsWithDuration < r.chains
                      ? `Only ${r.chainsWithDuration} of ${r.chains} chains have time data — the rest exist only as vault markdown (no timestamps or tokens), so this period undercounts.`
                      : undefined
                  }
                >
                  {fmtDurationMsBlock(r.durationMs)}
                  {r.chainsWithDuration < r.chains && (
                    <span className="ml-0.5 text-warning-vivid/80">*</span>
                  )}
                </td>
                {anyTokens && (
                  <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-foreground/70">
                    {r.hasTokens ? formatTokens(r.inputTokens) : '—'}
                  </td>
                )}
                {anyTokens && (
                  <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-foreground/70">
                    {r.hasTokens ? formatTokens(r.outputTokens) : '—'}
                  </td>
                )}
                {anyTokens && (
                  <td
                    className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums text-foreground/70"
                    title={COST_CELL_TITLE}
                  >
                    {fmtCostCell(r.costUsd, r.unpricedSessions, r.hasTokens)}
                  </td>
                )}
              </tr>
              {expandedKey === r.key && expandedDigest && (
                <tr className="border-b border-border/20 bg-foreground/[0.02]">
                  <td
                    colSpan={anyTokens ? 9 : 6}
                    className="px-3 py-2"
                    style={{ width: 0, maxWidth: 0 }}
                  >
                    <PeriodDigest digest={expandedDigest} isDark={isDark} onDrill={onSelectRange && (() => onSelectRange({ startIso: r.startIso, endIso: r.endIso }))} />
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
              <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-foreground/85">
                {totals.chains}
              </td>
              <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-foreground/85">
                {totals.sessions}
              </td>
              <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-foreground/85">
                {totals.msgs.toLocaleString()}
              </td>
              <td
                className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-foreground/85"
                title="Interval-merged across all chains — overlaps not double-counted"
              >
                {fmtDurationMsBlock(totals.durationMs)}
              </td>
              {anyTokens && (
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-foreground/85">
                  {totals.hasTokens ? formatTokens(totals.inputTokens) : '—'}
                </td>
              )}
              {anyTokens && (
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-foreground/85">
                  {totals.hasTokens ? formatTokens(totals.outputTokens) : '—'}
                </td>
              )}
              {anyTokens && (
                <td
                  className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums text-foreground/85"
                  title={COST_CELL_TITLE}
                >
                  {fmtCostCell(totals.costUsd, totals.unpricedSessions, totals.hasTokens)}
                </td>
              )}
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

/** What was worked on in one period, project by project. */
function PeriodDigest({ digest, isDark, onDrill }: {
  digest: ReturnType<typeof projectDigestBlock>
  isDark: boolean
  /** Shows the period's sessions. */
  onDrill?: () => void
}) {
  if (digest.length === 0) {
    return <span className="text-caption text-muted-foreground/70">No project activity in this period.</span>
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
              <span className="tabular-nums text-muted-foreground/60">
                {formatTabCountBlock(d.chains, 'chain')} ·{' '}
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
