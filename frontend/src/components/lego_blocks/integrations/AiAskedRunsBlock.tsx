import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { useState } from 'react'
import { useVisibleIntervalBlock } from '@/components/lego_blocks/hooks/shared/useVisibleIntervalBlock'
import { clearAiTelemetryEventsBlock } from '@/services/lego_blocks/integrations/aiTelemetryBlock'
import { clearIntelligenceCacheBlock } from '@/services/lego_blocks/integrations/intelligence/intelligenceCacheBlock'
import { isAiProvider } from '@/services/lego_blocks/integrations/aiProviderBlock'
import { aiChoiceNameBlock } from '@/services/lego_blocks/units/aiModelNameBlock'
import { showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { listAiTelemetryEventsOrch, type AiTelemetryEvent } from '@/services/orchestrators/aiTelemetryOrch'

const SHOWN = 12

function whatBlock(event: AiTelemetryEvent): string {
  const { action, filePath } = event.metadata ?? {}
  if (event.useCase === 'settings-test') return 'Sign-in check'
  if (event.useCase.startsWith('personal-tab.')) return `Asked by ${event.useCase.slice('personal-tab.'.length)}`
  if (event.useCase === 'steward.metadata.proposal_generation') {
    return typeof filePath === 'string' ? `Properties for ${filePath.split('/').pop()}` : 'Suggested properties'
  }
  if (typeof action === 'string' && action) return `${action[0].toUpperCase()}${action.slice(1).replace(/[_-]/g, ' ')}`
  return event.useCase.endsWith('assist') ? 'Writing help' : event.useCase
}

function whenBlock(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const time = date.toLocaleTimeString(appLocaleBlock(), { hour: 'numeric', minute: '2-digit' })
  return date.toDateString() === new Date().toDateString() ? time : `${date.toLocaleDateString(appLocaleBlock(), { month: 'short', day: 'numeric' })}, ${time}`
}

/** The end of AI Runs: what you asked AI for yourself (writing help, suggested properties, a tab's question), and forgetting saved answers. */
export default function AiAskedRunsBlock() {
  const [events, setEvents] = useState(() => listAiTelemetryEventsOrch(200))
  const [open, setOpen] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  // The log has no way to say it changed; it is read again only while the sheet is open.
  useVisibleIntervalBlock(() => setEvents(listAiTelemetryEventsOrch(200)), 3000)
  const shown = all ? events : events.slice(0, SHOWN)
  const quiet = 'text-micro text-muted-foreground transition-colors hover:text-foreground'

  return (
    <div className="space-y-5 p-3 pt-0 text-xs">
      <section>
        <div className="mb-1 flex items-center gap-2 px-1">
          <h3 className="text-label font-semibold text-foreground">You asked</h3>
          {events.length > 0 && <button type="button" onClick={() => { clearAiTelemetryEventsBlock(); setEvents([]) }} className={`ml-auto ${quiet}`}>Clear</button>}
        </div>
        {events.length === 0 && <p className="px-1 text-caption text-muted-foreground">Nothing yet. Writing help and suggested properties show here.</p>}
        <div className="divide-y divide-border/40">
          {shown.map(event => (
            <div key={event.id}>
              <button type="button" aria-expanded={open === event.id} onClick={() => setOpen(open === event.id ? null : event.id)} className="flex w-full items-baseline gap-3 px-1 py-1.5 text-left transition-colors hover:bg-muted/40">
                <span className={`min-w-0 flex-1 truncate ${event.status === 'error' ? 'text-destructive' : 'text-foreground'}`}>{whatBlock(event)}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">{event.status === 'error' ? 'Failed' : event.latencyMs ? `${(event.latencyMs / 1000).toFixed(1)} s` : ''}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">{whenBlock(event.requestedAt)}</span>
              </button>
              {open === event.id && (
                <dl className="space-y-0.5 px-1 pb-2 text-caption text-muted-foreground">
                  <div>{isAiProvider(event.provider) ? aiChoiceNameBlock(event.provider, event.model) : `${event.provider} · ${event.model}`}</div>
                  {event.totalTokens !== undefined && <div>{event.inputTokens ?? 0} tokens in, {event.outputTokens ?? 0} out</div>}
                  {typeof event.metadata?.reason === 'string' && <div>{event.metadata.reason}</div>}
                  {event.errorMessage && <div className="break-words text-destructive">{event.errorMessage}</div>}
                </dl>
              )}
            </div>
          ))}
        </div>
        {events.length > SHOWN && <button type="button" onClick={() => setAll(prev => !prev)} className={`mt-1 px-1 ${quiet}`}>{all ? 'Show fewer' : `Show all ${events.length}`}</button>}
      </section>
      <button
        type="button"
        title="The next run of each task asks the AI again"
        onClick={() => { void clearIntelligenceCacheBlock().then(() => showTabNoticeBlock({ text: 'Saved answers forgotten. Each task asks the AI again next time.' })) }}
        className={`px-1 ${quiet}`}
      >
        Forget saved answers
      </button>
    </div>
  )
}
