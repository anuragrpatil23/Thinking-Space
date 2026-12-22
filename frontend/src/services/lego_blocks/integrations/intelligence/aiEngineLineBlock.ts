import { getManualOpenSourceAiCredentialsBlock } from '@/services/lego_blocks/integrations/aiCredentialStoreBlock'
import { ANY_LOCAL_MODEL, spokenAiModelNameBlock } from '@/services/lego_blocks/units/aiModelNameBlock'
import { describeEngineStateBlock, type EngineStateBlock } from '@/services/lego_blocks/units/intelligence/engineStatusBlock'
import { readTelemetryBlock } from '@/services/lego_blocks/units/intelligence/intelligenceTelemetryBlock'

/** Whether there is a local engine to speak of: one was set up, or one has answered. */
export function hasAiEngineBlock(engine: EngineStateBlock): boolean {
  return engine.kind !== 'unknown' || getManualOpenSourceAiCredentialsBlock() !== null
}

/** The model the engine runs: its own word, else the one chosen in Settings, else the last run's. */
export function aiEngineModelBlock(engine: EngineStateBlock): string | null {
  const chosen = getManualOpenSourceAiCredentialsBlock()?.model
  return engine.model
    || (chosen !== ANY_LOCAL_MODEL && chosen)
    || readTelemetryBlock().find(run => run.providerId === 'openai-compat' && run.model !== ANY_LOCAL_MODEL)?.model
    || null
}

/** "2 running, 3 waiting"; empty when there is nothing. */
export function aiEngineJobsBlock(running: number, queued: number): string {
  return [running > 0 && `${running} running`, queued > 0 && `${queued} waiting`].filter(Boolean).join(', ')
}

/** The engine in one line, for the top bar's menu; red when it is down. */
export function aiEngineLineBlock({ engine, running, queued }: { engine: EngineStateBlock; running: number; queued: number }): { text: string; bad?: boolean } {
  if (!hasAiEngineBlock(engine)) return { text: 'No AI engine set up' }
  const { label, tone } = describeEngineStateBlock(engine)
  const model = tone === 'ok' ? aiEngineModelBlock(engine) : null
  return {
    text: [
      engine.kind === 'unknown' ? 'Checking the AI engine…' : `AI engine ${label.toLowerCase()}`,
      model && spokenAiModelNameBlock(model),
      aiEngineJobsBlock(running, queued),
    ].filter(Boolean).join(' · '),
    ...(tone === 'down' ? { bad: true } : {}),
  }
}
