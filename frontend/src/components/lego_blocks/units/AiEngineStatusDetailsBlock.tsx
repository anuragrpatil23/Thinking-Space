import type { AiEngineStatusBlock } from '@/components/lego_blocks/hooks/shared/useAiEngineStatusBlock'
import StatusPartBlock from '@/components/lego_blocks/units/StatusPartBlock'
import { WorkspaceFactRowBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { cn } from '@/lib/utils'
import { aiEngineJobsBlock, aiEngineModelBlock, hasAiEngineBlock } from '@/services/lego_blocks/integrations/intelligence/aiEngineLineBlock'
import { currentLocalModelBlock } from '@/services/lego_blocks/integrations/intelligence/localModelBlock'
import { shortAiModelNameBlock } from '@/services/lego_blocks/units/aiModelNameBlock'
import { describeEngineSpeedBlock, describeEngineStateBlock, ENGINE_DOT_CLASS } from '@/services/lego_blocks/units/intelligence/engineStatusBlock'
import { timeAgoBlock } from '@/services/lego_blocks/units/timeAgoBlock'

/** How the AI engine stands, in full: the top of the AI engine and runs sheet. While it is away it
 *  says why, when it comes back, and that nothing waiting was lost: jobs pause, they do not fail. */
export default function AiEngineStatusDetailsBlock({ status, now }: { status: AiEngineStatusBlock; now: number }) {
  const { engine, running, queued, recentTokensPerSecond } = status
  if (!hasAiEngineBlock(engine)) {
    return <StatusPartBlock title="AI engine"><p className="text-muted-foreground">None set up. Settings ▸ AI connects a local model.</p></StatusPartBlock>
  }
  const view = describeEngineStateBlock(engine, now)
  const away = view.tone === 'waiting' || view.tone === 'paused' || view.tone === 'down'
  const model = aiEngineModelBlock(engine)
  const off = currentLocalModelBlock(null, engine).notices.filter(notice => notice.kind !== 'off').map(notice => notice.text).join(' ')
  const speed = describeEngineSpeedBlock(engine.speed, recentTokensPerSecond)
  const failure = engine.lastFailure
  const failedAt = failure?.at ? Date.parse(failure.at) : Number.NaN
  const during = failure?.inFlight.map(job => job.job ?? job.requestId.slice(0, 8)).join(', ')
  return (
    <StatusPartBlock title="AI engine">
      <WorkspaceFactRowBlock
        dense
        label="Status"
        tone={view.tone === 'down' ? 'down' : null}
        value={<><span className={cn('mr-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle', ENGINE_DOT_CLASS[view.tone])} />{view.label}</>}
        sub={view.detail}
      />
      {model && <WorkspaceFactRowBlock dense label="Model" value={<span title={model}>{shortAiModelNameBlock(model)}</span>} sub={off || undefined} />}
      <WorkspaceFactRowBlock
        dense
        label="Jobs"
        value={(engine.kind === 'paused' ? aiEngineJobsBlock(0, running + queued) : aiEngineJobsBlock(running, queued)) || 'None right now'}
        sub={away && running + queued > 0 ? 'Paused, none lost. They go on when the engine is back.' : undefined}
      />
      {speed && <WorkspaceFactRowBlock dense label="Speed" value={speed} />}
      {failure && (
        <WorkspaceFactRowBlock
          dense
          label="Last failure"
          value={<>
            {failure.reason ?? 'No reason given'}
            {!Number.isNaN(failedAt) && <span title={new Date(failedAt).toLocaleString()}>, {timeAgoBlock(failedAt, now)}</span>}
          </>}
          sub={(failure.detail || during) && <>
            {failure.detail && <span className="line-clamp-3" title={failure.detail}>{failure.detail}</span>}
            {during && <span className="block">Running at the time: {during}</span>}
          </>}
        />
      )}
    </StatusPartBlock>
  )
}
