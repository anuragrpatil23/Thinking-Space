import {
  listAiTelemetryEventsBlock,
  type AiTelemetryEvent,
  type RecordAiTelemetryInput,
} from '@/services/lego_blocks/integrations/aiTelemetryBlock'

export type { AiTelemetryEvent, RecordAiTelemetryInput }

export function listAiTelemetryEventsOrch(limit = 100, useCase?: string): AiTelemetryEvent[] {
  const events = listAiTelemetryEventsBlock(limit)
  if (!useCase) return events
  return events.filter(event => event.useCase === useCase)
}
