// Run controls + live log + transcript history for the active schedule.
// Layout (top to bottom):
//   - Status bar (pill, pid, enable toggle, Fire/Delete)
//   - Live log pane (visible while firing; collapses on idle to show last
//     fire's feedback line)
//   - Transcript history list (newest first, click to expand inline)

import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { useEffect, useRef } from 'react'
import { ChevronDown, ChevronRight, Play } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { cn } from '@/lib/utils'
import type { ScheduleSpecBlock } from '@/services/lego_blocks/integrations/schedulesBlock'
import { useScheduleRunBlock, type ScheduleRunBlock } from '@/components/lego_blocks/hooks/shared/useScheduleRunBlock'
import ChipBadgeBlock from '@/components/lego_blocks/units/ChipBadgeBlock'
import { StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { panelClassBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'

interface Props {
  spec: ScheduleSpecBlock
  /** Called when something changes that the parent should re-fetch (toggle, fire result, etc.). */
  onChanged?: () => void
  /** The schedule as the switch saved it. */
  onSaved?: (spec: ScheduleSpecBlock) => void
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(2)} MB`
}

/** To the second, on this Mac's clock: what comes with a line is UTC. */
function formatLogTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(appLocaleBlock(), { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

function formatTimestamp(iso: string): string {
  try {
    const d = new Date(iso)
    return d.toLocaleString(appLocaleBlock(), { dateStyle: 'short', timeStyle: 'medium' })
  } catch {
    return iso
  }
}

// Telegram-conversation schedules have a second axis of "doneness" that
// overrides the launchd loaded/not-loaded pill: even when the launchd job
// is loaded and the runner has long since exited 0, the conversation may
// still be open and awaiting a user reply. Surface that explicitly so
// exit-0 doesn't read as "done."
function pillOf({ enabled, status, isTelegramConvSpec, convStatus }: ScheduleRunBlock) {
  return !enabled
    ? { text: 'Disabled', tone: 'neutral' as const }
    : convStatus.isActive
      ? { text: 'Awaiting reply', tone: 'info' as const }
      : isTelegramConvSpec && convStatus.hasConversation && convStatus.conv?.status === 'closed'
        ? {
            text: convStatus.conv?.closeReason
              ? `Closed (${convStatus.conv.closeReason})`
              : 'Closed',
            tone: 'good' as const,
          }
        : status.loaded
          ? { text: 'Loaded', tone: 'good' as const }
          : { text: 'Not loaded', tone: 'warning' as const }
}

/** Status and actions. */
function RunStatusBar({ run }: { run: ScheduleRunBlock }) {
  const { enabled, status, isTelegramConvSpec, convStatus, feedback, handleFire, handleToggle, handleDelete } = run
  const pill = pillOf(run)
  return (
    <section className={cn(panelClassBlock(), 'p-4')}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ChipBadgeBlock tone={pill.tone}>{pill.text}</ChipBadgeBlock>
          {status.pid && <span className="text-label leading-4 text-muted-foreground">pid {status.pid}</span>}
        </div>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-label leading-4">
            <Switch checked={enabled} onCheckedChange={handleToggle} disabled={feedback.state === 'running'} />
            Enabled
          </label>
          <Button onClick={handleFire} busy={feedback.state === 'running'} disabled={!enabled}>
            <Play />
            Fire now
          </Button>
          <Button
            square destructive
            onClick={handleDelete}
            disabled={feedback.state === 'running'}
            title="Delete"
          >
            <APP_ICONS.delete />
          </Button>
        </div>
      </div>
      {feedback.message && <StateLineBlock inline kind={feedback.state === 'error' ? 'failed' : 'done'} className="mt-2">{feedback.message}</StateLineBlock>}
      {isTelegramConvSpec && convStatus.hasConversation && (
        <div className="mt-2 text-label leading-4 text-muted-foreground">
          <span className="font-mono">{convStatus.conv?.convId}</span>
          {' · '}
          {convStatus.inboundCount} repl{convStatus.inboundCount === 1 ? 'y' : 'ies'}
          {convStatus.lastInboundAt && (
            <> · last {formatTimestamp(convStatus.lastInboundAt)}</>
          )}
        </div>
      )}
    </section>
  )
}

function LiveLog({ run }: { run: ScheduleRunBlock }) {
  const { feedback, liveLog } = run
  const liveLogRef = useRef<HTMLPreElement | null>(null)

  // Auto-scroll live log to bottom on new chunks.
  useEffect(() => {
    if (feedback.state === 'running' && liveLogRef.current) {
      liveLogRef.current.scrollTop = liveLogRef.current.scrollHeight
    }
  }, [liveLog, feedback.state])

  return (
    <section className={cn(panelClassBlock(), 'overflow-hidden')}>
      <div className="flex items-center justify-between border-b border-border/60 px-3 py-2">
        <div className="text-body font-semibold">
          {feedback.state === 'running' ? 'Live output' : 'Last run output'}
        </div>
        {feedback.state === 'running' && (
          <StateLineBlock inline kind="waiting" className="text-label">Running</StateLineBlock>
        )}
      </div>
      <pre
        ref={liveLogRef}
        className="max-h-72 overflow-y-auto bg-ink px-3 py-2 font-mono text-caption leading-snug text-ink-foreground"
      >
        {liveLog.length === 0
          ? <span className="text-muted-foreground">(no output yet)</span>
          : liveLog.map((chunk, i) => {
              const hhmmss = formatLogTime(chunk.timestamp)
              return (
                <div key={i} className="whitespace-pre-wrap break-words">
                  <span className="select-none pr-2 text-muted-foreground">{hhmmss}</span>
                  <span className={chunk.channel === 'stderr' ? 'text-destructive-vivid' : 'text-ink-foreground'}>
                    {chunk.line || ' '}
                  </span>
                </div>
              )
            })}
      </pre>
    </section>
  )
}

function RunHistory({ history }: { history: ScheduleRunBlock['history'] }) {
  const { transcripts, transcriptsLoading, openTranscript, openTranscriptBody, handleOpenTranscript } = history
  return (
    <section className={cn(panelClassBlock(), 'overflow-hidden')}>
      <div className="flex items-center justify-between border-b border-border/60 px-3 py-2">
        <div className="text-body font-semibold">
          Run history
        </div>
        <span className="text-label text-muted-foreground">
          {transcripts.length > 0 && `${transcripts.length} run${transcripts.length === 1 ? '' : 's'}`}
        </span>
      </div>
      {transcripts.length === 0 ? (
        <StateLineBlock kind={transcriptsLoading ? 'waiting' : 'empty'}>
          {transcriptsLoading ? 'Reading the past runs…' : <>No runs yet. Click <strong>Fire now</strong> to test, or wait for the next scheduled time.</>}
        </StateLineBlock>
      ) : (
        <ul className="divide-y divide-border/60">
          {transcripts.map((t) => {
            const isOpen = openTranscript === t.filename
            return (
              <li key={t.filename}>
                <button
                  type="button"
                  onClick={() => handleOpenTranscript(t.filename)}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-label leading-4 hover:bg-accent/40"
                >
                  {isOpen
                    ? <ChevronDown className="h-3 w-3 shrink-0" />
                    : <ChevronRight className="h-3 w-3 shrink-0" />}
                  <span className="flex-1 font-mono">{formatTimestamp(t.startedAt)}</span>
                  <span className="text-label text-muted-foreground">{formatBytes(t.sizeBytes)}</span>
                </button>
                {isOpen && (
                  <pre className="max-h-72 overflow-y-auto bg-ink px-3 py-2 font-mono text-caption leading-snug whitespace-pre-wrap break-words text-ink-foreground">
                    {openTranscriptBody}
                  </pre>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

export default function ScheduleRunControlsBlock({ spec, onChanged, onSaved }: Props) {
  const run = useScheduleRunBlock(spec, onChanged, onSaved)
  return (
    <div className="space-y-3">
      <RunStatusBar run={run} />
      {(run.feedback.state === 'running' || run.liveLog.length > 0) && <LiveLog run={run} />}
      <RunHistory history={run.history} />
    </div>
  )
}
