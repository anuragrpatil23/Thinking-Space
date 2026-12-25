import type { Infer, SchemaNode } from '@/services/lego_blocks/units/intelligence/schemaBlock'
import type { IntelligenceErrorKind } from '@/services/lego_blocks/units/intelligence/intelligenceErrorsBlock'

// Asking an AI for an answer in a shape, for a tab: a thin door onto runContract, which checks the
// shape, remembers the answer and takes one question at a time. The heavy part is loaded when
// first asked (docs/contracts/STARTUP-PERFORMANCE.md).

/** An object of named parts, or plain text. */
export type TabAiShapeBlock = Extract<SchemaNode, { kind: 'object' | 'string' }>

export interface AskTabAiShapeBlock<S extends TabAiShapeBlock> {
  tab: string
  /** What is asked for, in a word or two ("find-passages"): with `tab`, the name it goes by on the AI runs page. */
  task: string
  /** One more whenever the instructions or the shape change: answers to the old ones are not used again. */
  version: number
  /** What to do and by which rules. The shape is added to it by itself. */
  instructions: string
  shape: S
  /** For what must not leave the computer: only a model on this Mac is asked, never another AI instead, and nothing is remembered. */
  onlyOnThisMac?: boolean
  /** Ask anew, though the answer to this question is remembered. */
  refresh?: boolean
  /** Nobody is waiting on the page for it: it lets questions with someone waiting go first. */
  background?: boolean
  signal?: AbortSignal
  timeoutMs?: number
}

/** Why there is no answer: `message` is for the person. `shape`: it answered, and not in the shape. */
export class TabAiProblemBlock extends Error {
  constructor(message: string, readonly problem: 'none' | 'shape' | 'too-long' | 'stopped' | 'failed') { super(message) }
}

const PROBLEMS: Partial<Record<IntelligenceErrorKind, [TabAiProblemBlock['problem'], string]>> = {
  'no-provider-configured': ['none', 'No AI is set up yet. Add one in Settings, under AI.'],
  'no-model-available': ['none', 'The AI has no model loaded. Load one and try again.'],
  'schema-violation': ['shape', 'The AI answered in a form that could not be read. Try again.'],
  'malformed-response': ['shape', 'The AI answered in a form that could not be read. Try again.'],
  'empty-content': ['shape', 'The AI gave no answer. Try again.'],
  truncated: ['too-long', 'The AI’s answer was cut off because it was too long.'],
  'context-overflow': ['too-long', 'That is more text than this AI can read at once.'],
  timeout: ['failed', 'The AI took too long, so it was stopped.'],
  aborted: ['stopped', 'Stopped.'],
}

/**
 * Ask an AI and get its answer in a declared shape, checked: `value` has the shape's own type, and an
 * answer that does not fit is an error, never half an answer. What it says can still be wrong; check
 * its quotations with `findQuotationBlock`.
 */
export async function askTabAiShapeOrch<S extends TabAiShapeBlock>(ask: AskTabAiShapeBlock<S>, question: string): Promise<{ value: Infer<S>; model: string; provider: string }> {
  if (!question.trim()) throw new Error('There is nothing to ask.')
  const [{ runContract }, { defineContractBlock }, model] = await Promise.all([
    import('@/services/orchestrators/intelligenceOrch'),
    import('@/services/lego_blocks/units/intelligence/promptContractBlock'),
    // First, for its good sentences. What holds is the check where the question is sent.
    ask.onlyOnThisMac ? import('@/services/orchestrators/tabServicesOrch').then(({ findLocalAiOrch }) => findLocalAiOrch()).then(local => local.model, (cause: unknown) => { throw new TabAiProblemBlock(cause instanceof Error ? cause.message : String(cause), 'none') }) : undefined,
  ])
  if (!ask.onlyOnThisMac) await import('@/services/lego_blocks/integrations/aiKeysClientBlock').then(({ startAiKeysBlock }) => startAiKeysBlock())
  const contract = defineContractBlock({
    id: `personal-tab.${ask.tab}.${ask.task}`,
    promptVersion: ask.version,
    outputSchema: ask.shape,
    buildRequest: (words: string) => ({ system: ask.instructions, messages: [{ role: 'user' as const, content: words }], temperature: 0 }),
    finalize: (value: Infer<S>) => (typeof value === 'string' && !value.trim() ? null : { value, meta: {} }),
  })
  const answer = await runContract(contract, question, {
    ...(ask.onlyOnThisMac ? { onlyThisComputer: true, model } : {}),
    refresh: ask.refresh,
    signal: ask.signal,
    timeoutMs: ask.timeoutMs,
    priority: ask.background ? 'background' : 'interactive',
  })
  if (answer.ok) return { value: answer.value as Infer<S>, model: answer.model, provider: answer.providerId }
  const [problem, message] = PROBLEMS[answer.error.kind] ?? ['failed', answer.error.message]
  throw new TabAiProblemBlock(message, problem)
}
