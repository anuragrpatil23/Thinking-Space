import { useEffect, useState } from 'react'
import {
  clearTelemetryBlock,
  readTelemetryBlock,
  subscribeTelemetryBlock,
  type TelemetryEntry,
} from '@/services/lego_blocks/units/intelligence/intelligenceTelemetryBlock'
import {
  fmtClock, fmtMs, fmtTokens, fmtTps, groupByOriginBlock, groupFinishedBlock, subjectBlock, taskLabelBlock, tokensPerSecondBlock,
} from '@/services/lego_blocks/units/intelligence/runWordsBlock'
import { PayloadSection, RunRowBlock, RunTableBlock } from '@/components/lego_blocks/units/IntelligenceRunTableBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { HeadingBlock } from '@/components/lego_blocks/units/ui/HeadingBlock'
import { StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'

/** Every row shares it, so the columns line up. */
const FINISHED_GRID = 'grid grid-cols-[0.75rem_minmax(0,1fr)_6rem_2.5rem_2.5rem_3.5rem_3.5rem] items-center gap-x-2'

/** How many rows a source's table shows before folding the rest. */
const GROUP_VISIBLE = 6

/** A run as the text "Copy run" puts on the clipboard. */
function runTextBlock(entry: TelemetryEntry): string {
  const p = entry.payload!
  return [
    `task: ${entry.taskId}`,
    `model: ${entry.model} (${entry.providerId})`,
    `status: ${entry.status}${entry.finishReason ? ` · ${entry.finishReason}` : ''}`,
    entry.usage
      ? `tokens: ${entry.usage.promptTokens} in / ${entry.usage.completionTokens} out`
      : '',
    `latency: ${fmtMs(entry.latencyMs)}`,
    p.system ? `\n--- system ---\n${p.system}` : '',
    p.user ? `\n--- user ---\n${p.user}` : '',
    p.reasoning ? `\n--- reasoning ---\n${p.reasoning}` : '',
    p.response ? `\n--- output ---\n${p.response}` : '',
  ].filter(Boolean).join('\n')
}

/** What one run sent and got back, or why that is not there. */
function RunDetail({ entry }: { entry: TelemetryEntry }) {
  return (
    <div className="space-y-2 px-1 pb-2.5 pl-7">
      {entry.error && (
        <div className="rounded-control border border-destructive-vivid/30 bg-destructive-vivid/5 p-2 text-micro text-destructive-strong">
          <span className="font-mono">{entry.error.kind}</span>
          <div className="mt-0.5 opacity-90">{entry.error.message}</div>
          {entry.error.details && (
            <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap font-mono text-micro opacity-80">
              {JSON.stringify(entry.error.details, null, 2)}
            </pre>
          )}
        </div>
      )}
      {entry.status === 'cache-hit' && (
        <div className="text-micro text-muted-foreground/70">
          Served from cache — no prompt was sent, so there is nothing to show.
        </div>
      )}
      {entry.payload?.truncated && (
        <div className="text-micro text-warning">
          Some fields were truncated for display.
        </div>
      )}
      {/* Age-out is silent otherwise, and an empty detail view
          reads as "nothing was recorded" rather than "this run
          is old". */}
      {!entry.payload && entry.status !== 'cache-hit' && (
        <div className="text-micro text-muted-foreground/70">
          Prompt and output aged out — only the most recent runs keep theirs.
        </div>
      )}
      <PayloadSection label="System prompt" text={entry.payload?.system} />
      <PayloadSection label="User prompt" text={entry.payload?.user} />
      <PayloadSection label="Reasoning" text={entry.payload?.reasoning} />
      <PayloadSection label="Output" text={entry.payload?.response} defaultOpen />
      {entry.payload && (
        <Button
          variant="outline"
          size="sm"
          type="button"
          onClick={() => { void navigator.clipboard.writeText(runTextBlock(entry)) }}
        >
          Copy run
        </Button>
      )}
    </div>
  )
}

function FinishedRunRow({ entry, open, onToggle }: { entry: TelemetryEntry; open: boolean; onToggle: () => void }) {
  const tps = tokensPerSecondBlock(entry)
  const failed = entry.status === 'error'
  return (
    <div>
      <RunRowBlock
        grid={FINISHED_GRID}
        cells={[
          failed
            ? <span className="text-destructive">✕</span>
            : entry.reasoning === 'on' ? <span className="text-micro text-warning" title="Thinking on">✦</span> : null,
          <span className={failed ? 'text-destructive' : 'text-foreground/90'}>{subjectBlock(entry)}</span>,
          failed
            ? <span className="text-destructive/80">{entry.error?.kind ?? 'error'}</span>
            : taskLabelBlock(entry.taskId),
          entry.usage?.completionTokens ? fmtTokens(entry.usage.completionTokens) : null,
          tps != null ? fmtTps(tps) : null,
          <span className="text-foreground/80">{entry.latencyMs > 0 ? fmtMs(entry.latencyMs) : ''}</span>,
          <span className="text-micro">{fmtClock(entry.ts)}</span>,
        ]}
        onToggle={onToggle}
      />
      {open && <RunDetail entry={entry} />}
    </div>
  )
}

/** Consecutive cache hits of one task, as one row. */
function CacheHitsRow({ entries, open, onToggle }: { entries: TelemetryEntry[]; open: boolean; onToggle: () => void }) {
  const first = entries[0]
  return (
    <div>
      <RunRowBlock
        grid={FINISHED_GRID}
        cells={[
          <span className="text-muted-foreground">↺</span>,
          <span className="text-muted-foreground">{taskLabelBlock(first.taskId)}</span>,
          entries.length === 1 ? 'cache hit' : `${entries.length} cache hits`,
          null,
          null,
          null,
          <span className="text-micro">{fmtClock(first.ts)}</span>,
        ]}
        onToggle={onToggle}
      />
      {open && (
        <div className="space-y-0.5 px-1 pb-2 pl-7 pr-[5.75rem] text-micro text-muted-foreground">
          {entries.map(e => (
            <div key={e.id} className="flex gap-2">
              <span className="min-w-0 truncate">{subjectBlock(e)}</span>
              <span className="ml-auto shrink-0 tabular-nums">{fmtClock(e.ts)}</span>
            </div>
          ))}
          <div className="opacity-70">Served from cache — no prompt was sent.</div>
        </div>
      )}
    </div>
  )
}

/** The finished runs, one table for each part of the app that asked. */
export default function IntelligenceFinishedRunsBlock() {
  const [entries, setEntries] = useState<TelemetryEntry[]>(() => readTelemetryBlock())
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [expandedCache, setExpandedCache] = useState<number | null>(null)
  // Origins whose Finished table shows every row rather than the latest few.
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set())
  useEffect(() => subscribeTelemetryBlock(() => setEntries(readTelemetryBlock())), [])

  if (entries.length === 0) {
    return (
      <section>
        <HeadingBlock level="group" className="px-1">Finished</HeadingBlock>
        <StateLineBlock kind="empty" className="px-1">No runs yet. Session digests, titles and summaries land here as they run.</StateLineBlock>
      </section>
    )
  }
  return (
    <section className="space-y-4">
      <HeadingBlock
        level="group"
        className="px-1"
        trailing={
          <Button type="button" variant="outline" destructive size="sm" onClick={() => { clearTelemetryBlock(); setEntries([]) }}>
            Clear
          </Button>
        }
      >
        Finished
      </HeadingBlock>
      {groupByOriginBlock(entries).map(group => {
        const showAll = openGroups.has(group.origin.id)
        const rows = groupFinishedBlock(group.entries)
        const visible = showAll ? rows : rows.slice(0, GROUP_VISIBLE)
        return (
          <RunTableBlock
            key={group.origin.id}
            level="label"
            title={`${group.origin.label} · ${group.entries.length} ${group.entries.length === 1 ? 'run' : 'runs'}${group.failed ? ` · ${group.failed} failed` : ''}`}
            grid={FINISHED_GRID}
            head={['', 'Subject', 'Job', 'Out', 'e2e/s', 'Took', 'At']}
            right={group.summary && (
              <span className="text-micro tabular-nums text-muted-foreground">{group.summary}</span>
            )}
          >
            {visible.map(row => row.kind === 'cache' ? (
              <CacheHitsRow
                key={`cache-${row.entries[0].id}`}
                entries={row.entries}
                open={expandedCache === row.entries[0].id}
                onToggle={() => setExpandedCache(expandedCache === row.entries[0].id ? null : row.entries[0].id)}
              />
            ) : (
              <FinishedRunRow
                key={row.entry.id}
                entry={row.entry}
                open={expandedId === row.entry.id}
                onToggle={() => setExpandedId(expandedId === row.entry.id ? null : row.entry.id)}
              />
            ))}
            {rows.length > visible.length && (
              <button
                type="button"
                onClick={() => setOpenGroups(prev => new Set(prev).add(group.origin.id))}
                className="block w-full px-1 py-1.5 pl-7 text-left text-micro text-muted-foreground transition-colors hover:text-foreground"
              >
                +{rows.length - visible.length} more
              </button>
            )}
          </RunTableBlock>
        )
      })}
    </section>
  )
}
