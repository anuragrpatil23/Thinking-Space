// Typed error taxonomy so callers can distinguish "no server" from "model
// misbehaved" from "schema violation" without string-matching messages.
// Every error carries a `kind` and enough context for the diagnostics UI to
// render an actionable panel (which provider, which task, what went wrong).

export type IntelligenceErrorKind =
  | 'no-provider-configured'   // No provider is set up (missing creds/base URL)
  | 'provider-unreachable'     // Server down, network error, wrong URL
  | 'no-model-available'       // Provider reached, no model loaded (LM Studio empty)
  | 'timeout'                  // Request exceeded the configured budget
  | 'aborted'                  // AbortSignal fired (unmount/user cancel)
  | 'http-error'               // Non-2xx from the server
  | 'malformed-response'       // Server returned unparseable JSON
  | 'empty-content'            // Model produced only reasoning, no usable output
  | 'schema-violation'         // Output failed schema validation after repair
  | 'truncated'                // Hit the output stop-limit — a mid-sentence
                               // fragment, never a legitimately short answer
  | 'context-overflow'         // Prompt + reserved output exceeds the context
  | 'engine-crashed'           // Engine died under the request and retries ran
                               // out, or the same job was in flight for two
                               // deaths in a row (poison input)
  | 'internal'                 // Bug in our code

export interface IntelligenceError {
  kind: IntelligenceErrorKind
  message: string
  providerId?: string
  model?: string
  taskId?: string
  httpStatus?: number
  details?: Record<string, unknown>
}

/** Out of money, a key refused, a limit reached, nobody there, too much asked of it. A plain 500 can be the question's own fault. */
const AWAY_STATUS = new Set([401, 402, 403, 404, 408, 429, 502, 503, 504, 529])

/** The AI itself is away, so any other question would fail the same way: stop, set nothing aside, ask again later. */
export function isAiAwayBlock(error: IntelligenceError): boolean {
  switch (error.kind) {
    case 'no-provider-configured':
    case 'no-model-available':
    case 'provider-unreachable':
      return true
    case 'http-error':
      return AWAY_STATUS.has(error.httpStatus ?? 0)
    case 'engine-crashed':
      return error.details?.poison !== true
    default:
      return false
  }
}

export function makeIntelligenceErrorBlock(
  kind: IntelligenceErrorKind,
  message: string,
  extra: Partial<IntelligenceError> = {},
): IntelligenceError {
  return { kind, message, ...extra }
}
