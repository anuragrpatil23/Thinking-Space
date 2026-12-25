// Answers the app could make nothing of. Work on its own came back to them at every look, and paid each time:
// they are remembered, until the text or the model changes, or a person asks.

import { makeIntelligenceErrorBlock, type IntelligenceError, type IntelligenceErrorKind } from '@/services/lego_blocks/units/intelligence/intelligenceErrorsBlock'
import { readIntelligenceCacheBlock, writeIntelligenceCacheBlock } from './intelligenceCacheBlock'

/** What was asked: `key` holds a hash of its words, the model, and the room there was for an answer. */
export interface UselessAnswerPlaceBlock { taskId: string; key: string; providerId: string; model: string }

const USELESS_KINDS: ReadonlySet<IntelligenceErrorKind> = new Set(['schema-violation', 'empty-content', 'truncated', 'context-overflow'])
/** Declined, nothing usable, or cut off: kept with the answers, also when the app starts again. The others only until then. */
const KEPT_KINDS: ReadonlySet<IntelligenceErrorKind> = new Set(['empty-content', 'truncated'])
const MAX_REMEMBERED = 500
const remembered = new Map<string, IntelligenceError>()

const nameOf = ({ taskId, key }: UselessAnswerPlaceBlock) => `${taskId}:${key}`
const fileKeyOf = ({ key }: UselessAnswerPlaceBlock) => `useless|${key}`

export async function readUselessAnswerBlock(place: UselessAnswerPlaceBlock): Promise<IntelligenceError | null> {
  const known = remembered.get(nameOf(place))
  if (known) return known
  const record = await readIntelligenceCacheBlock(place.taskId, fileKeyOf(place))
  if (!record) return null
  try {
    const { kind, message } = JSON.parse(record.valueJson) as { kind: IntelligenceErrorKind; message: string }
    return KEPT_KINDS.has(kind) ? makeIntelligenceErrorBlock(kind, message, { taskId: place.taskId, providerId: place.providerId, model: place.model }) : null
  } catch {
    return null
  }
}

/** Any other way it ended (an answer, a limit, no network) is not remembered here. */
export async function rememberIfUselessBlock(place: UselessAnswerPlaceBlock, error: IntelligenceError | null): Promise<void> {
  remembered.delete(nameOf(place))
  if (!error || !USELESS_KINDS.has(error.kind)) return
  remembered.set(nameOf(place), error)
  if (remembered.size > MAX_REMEMBERED) remembered.delete(remembered.keys().next().value!)
  if (!KEPT_KINDS.has(error.kind)) return
  await writeIntelligenceCacheBlock({
    taskId: place.taskId,
    cacheKey: fileKeyOf(place),
    providerId: place.providerId,
    model: place.model,
    generatedAt: new Date().toISOString(),
    valueJson: JSON.stringify({ kind: error.kind, message: error.message }),
  })
}
