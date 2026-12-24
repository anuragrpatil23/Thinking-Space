// Live view of the intelligence subsystem: what is waiting, what is running,
// and what every finished run actually sent and got back.
//
// The pieces existed and nothing showed them. Queue depth was computable but
// uncalled, so a slow digest looked like a hung app rather than third in line.
// The prompt was never recorded at all, and the reasoning trace — the part that
// spends the tokens and shapes the answer while never appearing in the output —
// was parsed by both providers and dropped on the floor. This tab is where the
// run stops being a black box with a latency number on it.
//
// In-memory only, deliberately: a prompt carries vault text, and a debug view
// is not a reason to write your notes to a second place on disk.

import { useEffect, useState } from 'react'
import { RotateCw } from 'lucide-react'
import { useAiEngineStatusBlock } from '@/components/lego_blocks/hooks/shared/useAiEngineStatusBlock'
import AiEngineStatusDetailsBlock from '@/components/lego_blocks/units/AiEngineStatusDetailsBlock'
import { cn } from '@/lib/utils'
import {
  cancelQueuedIntelligenceJobBlock,
  listQueuedIntelligenceJobsBlock,
  subscribeIntelligenceQueueBlock,
  type QueuedJobBlock,
} from '@/services/lego_blocks/integrations/intelligence/jobQueueBlock'
import {
  cancelRunningJobBlock,
  listRunningJobsBlock,
  subscribeRunningJobsBlock,
  type RunningJob,
} from '@/services/lego_blocks/units/intelligence/runningJobsBlock'
import { fmtAgo, fmtClock, subjectBlock, taskLabelBlock } from '@/services/lego_blocks/units/intelligence/runWordsBlock'
import { PayloadSection, RunRowBlock, RunTableBlock } from '@/components/lego_blocks/units/IntelligenceRunTableBlock'
import IntelligenceFinishedRunsBlock from '@/components/lego_blocks/units/IntelligenceFinishedRunsBlock'
import { StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'

/** Column templates, one per table. Each section is its own table with only
 *  the columns that mean something for it; within a table every row shares the
 *  template, so the columns line up. Marker first, cancel slot last. */
const RUNNING_GRID = 'grid grid-cols-[0.75rem_minmax(0,1fr)_6rem_4rem_3.5rem_1rem] items-center gap-x-2'
const QUEUE_GRID = 'grid grid-cols-[0.75rem_minmax(0,1fr)_6rem_4rem_1rem] items-center gap-x-2'

interface LiveRunsProps<Job> {
  jobs: Job[]
  /** The one row, running or waiting, that is open. */
  expandedKey: string | null
  setExpandedKey: (key: string | null) => void
  now: number
}

function RunningJobs({ jobs, expandedKey, setExpandedKey, now }: LiveRunsProps<RunningJob>) {
  return (
    <RunTableBlock title="Running" grid={RUNNING_GRID} head={['', 'Subject', 'Job', 'Running', 'Started']}>
      {jobs.map(job => {
        const open = expandedKey === `run-${job.id}`
        return (
          <div key={`run-${job.id}`}>
            <RunRowBlock
              grid={RUNNING_GRID}
              cells={[
                // The bar is the "it's alive" signal: it breathes while
                // generating and holds still, amber, while the job waits
                // for the engine to come back.
                <span className={cn('h-3.5 w-0.5 rounded-full', job.waitingForEngine ? 'bg-warning-vivid/70' : 'animate-pulse bg-info-vivid/80')} />,
                <span className="font-medium text-foreground">{subjectBlock(job)}</span>,
                job.attempt != null
                  ? <span className="inline-flex items-center gap-1 text-warning">{job.waitingForEngine && <RotateCw className="h-2.5 w-2.5 shrink-0" />}retry {job.attempt}/2</span>
                  : taskLabelBlock(job.taskId),
                <span className="text-foreground/80">{fmtAgo(job.startedAt, now)}</span>,
                <span className="text-micro">{fmtClock(job.startedAt)}</span>,
              ]}
              onToggle={() => setExpandedKey(open ? null : `run-${job.id}`)}
              onCancel={() => cancelRunningJobBlock(job.id)}
              cancelTitle="Cancel this run"
            />
            {open && (
              <div className="space-y-2 px-1 pb-2.5 pl-7">
                {/* Empty only for the instant between the job registering
                    and its request being built — the row exists first so a
                    request that hangs during construction is still
                    cancellable. */}
                {!job.request ? (
                  <div className="text-micro text-muted-foreground/70">
                    Building the prompt…
                  </div>
                ) : (
                  <>
                    <PayloadSection label="System prompt" text={job.request.system} />
                    <PayloadSection label="User prompt" text={job.request.user} defaultOpen />
                  </>
                )}
              </div>
            )}
          </div>
        )
      })}
    </RunTableBlock>
  )
}

/** How many waiting jobs get a full row before the rest fold into one line. */
const QUEUE_VISIBLE = 3

function QueuedJobs({ jobs, expandedKey, setExpandedKey, now }: LiveRunsProps<QueuedJobBlock>) {
  const [queueOpen, setQueueOpen] = useState(false)
  if (jobs.length === 0) return null
  const visibleQueue = queueOpen ? jobs : jobs.slice(0, QUEUE_VISIBLE)
  const foldedQueue = queueOpen ? [] : jobs.slice(QUEUE_VISIBLE)
  return (
    <RunTableBlock title="Up next" grid={QUEUE_GRID} head={['#', 'Subject', 'Job', 'Waiting']}>
      {visibleQueue.map((job, i) => {
        const open = expandedKey === job.key
        return (
          <div key={`q-${job.key}`}>
            <RunRowBlock
              grid={QUEUE_GRID}
              cells={[
                <span className="text-micro text-muted-foreground/60">{i + 1}</span>,
                <span className="text-foreground/80">{subjectBlock(job)}</span>,
                job.priority === 'interactive'
                  ? <span className="text-link">runs next</span>
                  : taskLabelBlock(job.taskId),
                fmtAgo(job.queuedAt, now),
              ]}
              onToggle={() => setExpandedKey(open ? null : job.key)}
              onCancel={() => cancelQueuedIntelligenceJobBlock(job.key)}
              cancelTitle="Drop this job from the queue"
            />
            {open && (
              <div className="space-y-2 px-1 pb-2.5 pl-6">
                <div className="text-micro text-muted-foreground/70">
                  {job.providerId ?? 'provider unknown'} · queued {fmtClock(job.queuedAt)}
                </div>
                <div className="break-all font-mono text-micro text-muted-foreground/60">
                  {job.key}
                </div>
                {/* Deliberately labelled input, not prompt: a queued job
                    has not built its request yet, and calling this "prompt"
                    would be a claim about text that does not exist. */}
                <PayloadSection label="Input (prompt not built yet)" text={job.inputPreview} defaultOpen />
              </div>
            )}
          </div>
        )
      })}
      {foldedQueue.length > 0 && (
        <button
          type="button"
          onClick={() => setQueueOpen(true)}
          className="block w-full truncate px-1 py-1.5 pl-7 text-left text-micro text-muted-foreground transition-colors hover:text-foreground"
        >
          +{foldedQueue.length} more · {foldedQueue.map(j => subjectBlock(j)).join(' · ')}
        </button>
      )}
    </RunTableBlock>
  )
}

export default function IntelligenceRunsTabBlock() {
  const [queued, setQueued] = useState<QueuedJobBlock[]>(() => listQueuedIntelligenceJobsBlock())
  const [running, setRunning] = useState<RunningJob[]>(() => listRunningJobsBlock())
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
  const engineStatus = useAiEngineStatusBlock(true)
  // Drives the elapsed counters. Only ticks while something is in flight, so an
  // idle panel costs nothing — see the energy contract.
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => subscribeIntelligenceQueueBlock(() => {
    setQueued(listQueuedIntelligenceJobsBlock())
  }), [])
  useEffect(() => subscribeRunningJobsBlock(() => setRunning(listRunningJobsBlock())), [])

  const busy = running.length > 0 || queued.length > 0
  useEffect(() => {
    if (!busy) return
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [busy])

  return (
    <div className="space-y-5 p-3 text-label leading-4">
      <div className="px-1"><AiEngineStatusDetailsBlock status={engineStatus} now={now} /></div>

      {!busy && (
        <StateLineBlock inline kind="empty" className="px-1">Nothing running. Up to four small jobs run at once, two when a big one is involved; the rest wait in line.</StateLineBlock>
      )}

      {running.length > 0 && <RunningJobs jobs={running} expandedKey={expandedKey} setExpandedKey={setExpandedKey} now={now} />}
      <QueuedJobs jobs={queued} expandedKey={expandedKey} setExpandedKey={setExpandedKey} now={now} />
      <IntelligenceFinishedRunsBlock />
    </div>
  )
}
