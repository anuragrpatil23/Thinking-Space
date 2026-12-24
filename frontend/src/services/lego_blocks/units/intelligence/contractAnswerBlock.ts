// Reads what a model answered to a contract: whole, in the asked shape, and of use to the task.

import type { Contract, ContractOutput } from './promptContractBlock'
import type { IntelligenceResponse } from './intelligenceRequestBlock'
import { makeIntelligenceErrorBlock, type IntelligenceError } from './intelligenceErrorsBlock'
import { stripReasoningLeakageBlock } from './reasoningStripBlock'
import { type Infer, type SchemaNode, validateBlock } from './schemaBlock'

export type ContractAnswerBlock =
  | { ok: true; output: ContractOutput<unknown> }
  | { ok: false; error: IntelligenceError }

function extractJsonFromContent(content: string): unknown {
  // Fast path: content already looks like JSON.
  const trimmed = content.trim()
  if (!trimmed) return null
  const first = trimmed[0]
  if (first === '{' || first === '[') {
    try { return JSON.parse(trimmed) } catch { /* fall through */ }
  }
  // Slow path: pull the first balanced JSON object out of the text. Handles
  // models that wrap output in fences or prose.
  const start = trimmed.indexOf('{')
  if (start < 0) return null
  let depth = 0
  let inString = false
  let escape = false
  for (let i = start; i < trimmed.length; i += 1) {
    const ch = trimmed[i]
    if (escape) { escape = false; continue }
    if (ch === '\\') { escape = true; continue }
    if (ch === '"') { inString = !inString; continue }
    if (inString) continue
    if (ch === '{') depth += 1
    else if (ch === '}') {
      depth -= 1
      if (depth === 0) {
        const chunk = trimmed.slice(start, i + 1)
        try { return JSON.parse(chunk) } catch { return null }
      }
    }
  }
  return null
}

/** `from` is what an error says of where the answer came from. */
export function readContractAnswerBlock<TInput, TOutputSchema extends SchemaNode>(
  contract: Contract<TInput, TOutputSchema>,
  input: TInput,
  response: IntelligenceResponse,
  from: Pick<IntelligenceError, 'providerId' | 'taskId' | 'model'>,
): ContractAnswerBlock {
  // A `length` finish means generation hit the stop-limit, which is set
  // far above any legitimate answer — so the output is a mid-sentence
  // fragment, not a short answer. Fail instead of validating and caching
  // it into the vault, where it would look like a real digest forever.
  if (response.finishReason === 'length') {
    return { ok: false, error: makeIntelligenceErrorBlock('truncated', 'Model hit the output stop-limit', from) }
  }

  // Strip inline reasoning leakage (top-level `reasoning` field is already
  // separate on the provider response).
  const stripped = stripReasoningLeakageBlock(response.content)

  let parsedValue: Infer<TOutputSchema>
  if (contract.outputSchema.kind === 'string') {
    // Trivial contracts (single string) skip JSON parsing so a bare text
    // response works even when the server ignores response_format.
    parsedValue = stripped.content as Infer<TOutputSchema>
  } else {
    const validation = validateBlock(contract.outputSchema, extractJsonFromContent(stripped.content))
    if (!validation.ok) {
      return {
        ok: false,
        error: makeIntelligenceErrorBlock('schema-violation', validation.errors.join('; '), {
          ...from,
          details: { rawContent: response.content.slice(0, 400) },
        }),
      }
    }
    parsedValue = validation.value
  }

  const output = contract.finalize(parsedValue, input)
  return output
    ? { ok: true, output }
    : { ok: false, error: makeIntelligenceErrorBlock('empty-content', 'Contract discarded model output', from) }
}
