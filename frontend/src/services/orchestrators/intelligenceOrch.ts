// Public surface for every internal AI task in the app. Consumers pass in a
// Contract (WHAT to do) and get back a typed, cached, provider-agnostic
// result. Callers never see raw HTTP, prompt strings, or model quirks.
//
// Design notes:
//   - `runContract` is the primary entry point. Handles: provider resolution,
//     model resolution, JSON-schema steering, sanitizer + validation, cache
//     read/write, telemetry, cancellation, timeout.
//   - `availability` and `diagnose` power the Settings → AI → Diagnostics panel.

import { cancelQueuedIntelligenceJobBlock, enqueueIntelligenceJobBlock, type JobPriorityBlock } from '@/services/lego_blocks/integrations/intelligence/jobQueueBlock'
import { ensureEngineMonitorBlock } from '@/services/lego_blocks/integrations/intelligence/engineMonitorBlock'
import { askThroughEngineDeathsBlock } from '@/services/lego_blocks/integrations/intelligence/engineRetryBlock'
import {
  readIntelligenceCacheBlock,
  writeIntelligenceCacheBlock,
} from '@/services/lego_blocks/integrations/intelligence/intelligenceCacheBlock'
import { readUselessAnswerBlock, rememberIfUselessBlock, type UselessAnswerPlaceBlock } from '@/services/lego_blocks/integrations/intelligence/uselessAnswersBlock'
import {
  listProvidersBlock,
  resolveProviderBlock,
} from '@/services/lego_blocks/integrations/intelligence/providerRegistryBlock'
import type { IntelligenceProvider } from '@/services/lego_blocks/integrations/intelligence/providers/providerInterfaceBlock'
import type { Contract } from '@/services/lego_blocks/units/intelligence/promptContractBlock'
import { resolveModelProfileBlock, resolveMaxOutputTokensBlock, checkContextFitBlock, type ModelProfile, type ProviderId } from '@/services/lego_blocks/units/intelligence/modelProfileBlock'
import {
  resolveContractThinkingBlock,
  type AiSettingsScope,
} from '@/services/lego_blocks/integrations/aiSettingsBlock'
import {
  type IntelligenceRequest,
} from '@/services/lego_blocks/units/intelligence/intelligenceRequestBlock'
import { readContractAnswerBlock } from '@/services/lego_blocks/units/intelligence/contractAnswerBlock'
import { type Infer, type SchemaNode, toJsonSchemaBlock } from '@/services/lego_blocks/units/intelligence/schemaBlock'
import {
  makeIntelligenceErrorBlock,
  type IntelligenceError,
} from '@/services/lego_blocks/units/intelligence/intelligenceErrorsBlock'
import { recordTelemetryBlock } from '@/services/lego_blocks/units/intelligence/intelligenceTelemetryBlock'
import { registerRunningJobBlock } from '@/services/lego_blocks/units/intelligence/runningJobsBlock'

/** Single backstop for a stuck request. Deliberately generous: local
 *  inference is slow and reasoning is unbounded by design, so a request that
 *  is merely SLOW must never be killed — only one that is genuinely hung.
 *  Measured for scale: 31 tok/s on a dense 27B, and prefill alone is ~30s at
 *  21k prompt tokens. A tighter limit would abort real work.
 *
 *  Note this is the only governor on how long a model may think, so it also
 *  bounds how long a job holds one of the queue's concurrency slots. */
const REQUEST_TIMEOUT_MS = 30 * 60_000
export interface RunContractOptions {
  provider?: ProviderId
  /** Override the provider's default model. Rare — Settings usually decides. */
  model?: string
  /** Force cache miss (still writes back). */
  refresh?: boolean
  /** Per-call timeout. Defaults to REQUEST_TIMEOUT_MS. */
  timeoutMs?: number
  /** Cancel from the caller (component unmount, etc.). */
  signal?: AbortSignal
  /** Settings scope this run belongs to. When set, the user's per-scope
   *  thinking preference decides reasoning for local models. Omit to keep the
   *  reasoning-off default. */
  scope?: AiSettingsScope
  /** `interactive` when a person is on screen waiting for this result; it then
   *  takes the next free slot ahead of background work. Defaults to background. */
  priority?: JobPriorityBlock
  /**
   * What is asked must not leave this computer. Only the local provider is used, the address and
   * the model are checked where the request goes out (thisComputerBlock.ts), and nothing of the
   * question or the answer is kept: not on disk, not on the AI runs page.
   */
  onlyThisComputer?: boolean
}

export interface RunContractSuccess<T> {
  ok: true
  value: T
  meta: Record<string, unknown>
  providerId: ProviderId
  model: string
  cacheHit: boolean
}

export interface RunContractFailure {
  ok: false
  error: IntelligenceError
}

export type RunContractResult<T> = RunContractSuccess<T> | RunContractFailure

/** Whether to suppress the model's hidden reasoning for this run.
 *
 *  Internal tasks want single-shot answers, so reasoning-off stays the default
 *  and only an EXPLICIT opt-in flips it. That asymmetry is deliberate: the
 *  thinking setting defaults to on (right for chat, where the user is watching
 *  a stream), but a contract run is a single shot against a fixed token budget
 *  — silently enabling reasoning there makes every digest slower and risks the
 *  answer being truncated by the reasoning trail. So an untouched setting must
 *  mean "off here" even though it reads as "on" for chat.
 *
 *  Precedence: scope override > provider-level setting > off.
 *  Local models only — the toggle is opensource-ai-only and reasoning is
 *  already opt-in on the Anthropic providers. Returns undefined when the model
 *  is known not to think; one nobody has described is told not to. */
function resolveDisableReasoningBlock(
  profile: ModelProfile,
  providerId: ProviderId,
  scope: AiSettingsScope | undefined,
): boolean | undefined {
  if (!profile.hasReasoningMode) return undefined
  if (!scope || providerId !== 'openai-compat') return true
  return !resolveContractThinkingBlock(scope, 'opensource-ai')
}

/**
 * Will reasoning actually run for this scope, right now?
 *
 * Deliberately resolved through the same path a real run takes — provider,
 * model, profile, `resolveDisableReasoningBlock` — rather than read off the
 * setting. A model with no reasoning mode ignores the toggle entirely, so a
 * caller that compared "the user asked for thinking" against "thinking
 * happened" would see a permanent mismatch and regenerate forever. Asking the
 * question the same way the answer is produced is what keeps those two in step.
 *
 * False when nothing could run at all (no provider, no model): a record that
 * cannot be generated is not one that should be considered out of date.
 */
export async function contractReasoningWillRunOrch(
  scope: AiSettingsScope,
  options: { provider?: ProviderId; model?: string } = {},
): Promise<boolean> {
  try {
    const provider = resolveProviderBlock(options.provider)
    if (!provider || !(await provider.isConfigured?.())) return false
    const resolved = await resolveModelForRun(provider, options.model)
    if (!resolved) return false
    return resolveDisableReasoningBlock(resolved.profile, provider.id, scope) === false
  } catch {
    return false
  }
}

/** Telemetry label for a resolved reasoning state. undefined (no reasoning
 *  mode on this model) stays undefined rather than reporting a misleading
 *  "off" for a model that never had a toggle. */
function reasoningLabelBlock(disableReasoning: boolean | undefined): 'on' | 'off' | undefined {
  if (disableReasoning === undefined) return undefined
  return disableReasoning ? 'off' : 'on'
}

export interface DiagnosticsSnapshot {
  defaultProvider: ProviderId
  providers: Array<{
    id: ProviderId
    configured: boolean
    available: boolean
    defaultModel: string | null
    details: Record<string, unknown>
    reason?: string
  }>
}

// Hash inputs deterministically for cache keys. Web-crypto SHA-256 is
// available in Electron renderer and modern browsers. Falls back to a JSON
// string hash when subtle isn't available (SSR, tests).
async function hashInputBlock(value: unknown): Promise<string> {
  const json = JSON.stringify(value ?? null)
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(json)
    const digest = await crypto.subtle.digest('SHA-256', bytes)
    const arr = new Uint8Array(digest)
    let hex = ''
    for (let i = 0; i < arr.length; i += 1) hex += arr[i].toString(16).padStart(2, '0')
    return hex.slice(0, 32)
  }
  let h = 5381
  for (let i = 0; i < json.length; i += 1) h = ((h << 5) + h + json.charCodeAt(i)) | 0
  return (h >>> 0).toString(16)
}

async function resolveModelForRun(
  provider: IntelligenceProvider,
  explicit: string | undefined,
): Promise<{ model: string; profile: ModelProfile } | null> {
  if (provider.resolveModel) return provider.resolveModel(explicit)
  const model = explicit || (await provider.availability()).defaultModel
  return model ? { model, profile: resolveModelProfileBlock(model, provider.id) } : null
}

/**
 * Best-effort "what is this job about" from a contract input.
 *
 * Duck-typed on purpose. Every contract has its own input shape and none of them
 * owe this function anything, so it reads the two fields that happen to be near
 * universal across the AI-activity contracts and returns nothing when they are
 * absent. A missing label costs a row some context; requiring every contract to
 * declare one would cost every contract a field it does not need.
 */
function describeSubjectBlock(input: unknown): { project?: string; dateIso?: string; title?: string } {
  if (!input || typeof input !== 'object') return {}
  const o = input as Record<string, unknown>
  // Range-summary inputs name it `projectId`; session digests name it `project`.
  // Feed inputs name the outlet in `source` ("Reuters: Markets"), which stands
  // in for the project: where the item came from.
  const project =
    typeof o.project === 'string'
      ? o.project
      : typeof o.projectId === 'string'
        ? o.projectId
        : typeof o.source === 'string' && o.source
          ? o.source.split(':')[0].trim()
          : undefined
  const title = typeof o.title === 'string' && o.title.trim() ? o.title.trim() : undefined
  const dateIso =
    typeof o.startedIso === 'string'
      ? o.startedIso
      : typeof o.date === 'string'
        ? o.date
        : typeof o.rangeStartDate === 'string'
          ? o.rangeStartDate
          : undefined
  return { project, dateIso, title }
}

/** Rough prompt size from the input alone, before the prompt exists — enough
 *  for the queue to tell a 20k-token digest from a 500-token label. */
function estimateInputTokensBlock(input: unknown): number | undefined {
  try {
    const text = typeof input === 'string' ? input : JSON.stringify(input)
    return text ? Math.ceil(text.length / 4) : undefined
  } catch {
    return undefined
  }
}

/** Contract input as readable text for the queue view, capped. Falls back to a
 *  type name when the input will not serialise — a queued job with an
 *  unprintable input is still worth listing. */
function previewInputBlock(input: unknown): string | undefined {
  try {
    const text = typeof input === 'string' ? input : JSON.stringify(input, null, 2)
    if (!text) return undefined
    return text.length > 6_000 ? `${text.slice(0, 6_000)}\n… [truncated]` : text
  } catch {
    return `(unserialisable ${typeof input})`
  }
}

/** One contract to run, with everything about it decided: who is asked, how, and what it is about. */
interface ContractRun<TInput, TOutputSchema extends SchemaNode> {
  contract: Contract<TInput, TOutputSchema>
  input: TInput
  options: RunContractOptions
  provider: IntelligenceProvider
  model: string
  profile: ModelProfile
  disableReasoning: boolean | undefined
  cacheKey: string
  /** Same subject the queue and in-flight rows show, carried onto every
   *  telemetry record so a job keeps its identity after it finishes. */
  subject: ReturnType<typeof describeSubjectBlock>
}

type TelemetryRecord = Parameters<typeof recordTelemetryBlock>[0]

function recordRun(options: RunContractOptions, entry: TelemetryRecord): void {
  recordTelemetryBlock(options.onlyThisComputer === true ? withoutWordsBlock(entry) : entry)
}

/** Settles which provider and model a run goes to, or why it cannot. */
async function resolveRunTarget(
  taskId: string,
  options: RunContractOptions,
): Promise<{ provider: IntelligenceProvider; model: string; profile: ModelProfile } | RunContractFailure> {
  // Never the default one, and never the next that is set up: that can be a service online.
  const providerId = options.onlyThisComputer === true ? 'openai-compat' : options.provider
  let provider: IntelligenceProvider
  try {
    provider = resolveProviderBlock(providerId)
  } catch (err) {
    return failure({ kind: 'no-provider-configured', message: err instanceof Error ? err.message : String(err) })
  }
  if (!provider.isConfigured()) {
    return failure(makeIntelligenceErrorBlock('no-provider-configured', `Provider ${provider.id} not configured`, {
      providerId: provider.id,
      taskId,
    }))
  }
  const resolved = await resolveModelForRun(provider, options.model)
  if (!resolved) {
    return failure(makeIntelligenceErrorBlock('no-model-available', 'Provider has no model available', {
      providerId: provider.id,
      taskId,
    }))
  }
  return { provider, ...resolved }
}

/** The answer kept from an earlier run of the same question, or null. */
async function readKeptAnswer<TInput, TOutputSchema extends SchemaNode>(
  { contract, options, cacheKey, disableReasoning, subject }: ContractRun<TInput, TOutputSchema>,
): Promise<RunContractSuccess<unknown> | null> {
  const cached = await readIntelligenceCacheBlock(contract.id, cacheKey)
  if (!cached) return null
  try {
    const parsed = JSON.parse(cached.valueJson) as { value: unknown; meta: Record<string, unknown> }
    recordRun(options, {
      taskId: contract.id,
      ...subject,
      providerId: cached.providerId,
      model: cached.model,
      latencyMs: 0,
      status: 'cache-hit',
      cacheHit: true,
    })
    return {
      ok: true,
      value: parsed.value,
      // `reasoning` is re-derived rather than trusted from the cached meta:
      // the cache key already spans reasoning state, so a hit is by
      // definition a record produced under the same setting.
      meta: { reasoning: reasoningLabelBlock(disableReasoning), ...(parsed.meta ?? {}) },
      providerId: cached.providerId as ProviderId,
      model: cached.model,
      cacheHit: true,
    }
  } catch {
    // Corrupt record — regenerate.
    return null
  }
}

function buildContractRequest<TInput, TOutputSchema extends SchemaNode>(
  { contract, input, options, model, profile, disableReasoning }: ContractRun<TInput, TOutputSchema>,
): IntelligenceRequest {
  const built = contract.buildRequest(input, { model })
  // Attach the contract's output schema to the request so providers can
  // steer via native json_schema when they support it. Even when native
  // steering is unreliable, we also inject a plain-text instruction into
  // `system` describing the required JSON shape — belt-and-suspenders,
  // and readContractAnswerBlock handles the model's response.
  let system = built.system
  if (contract.outputSchema.kind !== 'string') {
    const schemaJson = JSON.stringify(toJsonSchemaBlock(contract.outputSchema))
    system = `${built.system}\n\nRespond with a single JSON object matching this schema (no prose, no code fence): ${schemaJson}`
  }
  return {
    ...built,
    system,
    model,
    // Contracts don't set this — the stop-limit is model policy, not task
    // policy. See resolveMaxOutputTokensBlock.
    maxTokens: resolveMaxOutputTokensBlock(profile, disableReasoning === false),
    responseSchema: contract.outputSchema.kind === 'string' ? undefined : contract.outputSchema,
    // When the contract didn't opt in explicitly, fall back to the reasoning
    // state of the run (contract override > scope setting > off).
    disableReasoning: built.disableReasoning ?? disableReasoning,
    // One id for every attempt of this job, so the engine's failure record
    // can pin consecutive deaths on the same input.
    requestId: crypto.randomUUID(),
    jobId: contract.id,
    onlyThisComputer: options.onlyThisComputer === true,
    timeoutMs: options.timeoutMs,
  }
}

/** Asks the model, once it is this run's turn. Every way it can end is written down here, but for a cancel. */
async function askAndRecord<TInput, TOutputSchema extends SchemaNode>(
  run: ContractRun<TInput, TOutputSchema>,
): Promise<RunContractResult<unknown>> {
  const { contract, input, options, provider, model, profile, disableReasoning, cacheKey, subject } = run
  const isPrivate = options.onlyThisComputer === true
  const from = { providerId: provider.id, taskId: contract.id, model }
  const reasoning = reasoningLabelBlock(disableReasoning)
  const record = (entry: Omit<TelemetryRecord, 'taskId' | 'providerId' | 'model'> & { model?: string }) =>
    recordRun(options, { ...from, ...subject, reasoning, ...entry })

  // A user-cancellable controller chained ahead of the timeout, so Settings
  // can abort a run that is merely slow without waiting out the timeout.
  const userCancel = new AbortController()
  if (options.signal) {
    if (options.signal.aborted) userCancel.abort(options.signal.reason)
    else options.signal.addEventListener('abort', () => userCancel.abort(options.signal!.reason), { once: true })
  }
  const runStartedAt = performance.now()
  // Hoisted so a thrown failure can still report the prompt it was given.
  let sentPayload: { system?: string; user?: string } | undefined
  const job = registerRunningJobBlock({
    ...from,
    ...subject,
    cancel: () => userCancel.abort(new DOMException('cancelled by user', 'AbortError')),
  })
  try {
    // Stopped while it waited its turn.
    userCancel.signal.throwIfAborted()
    const request = buildContractRequest(run)
    // What the debug panel replays. Captured once, here, so every exit below
    // reports the same prompt the model was actually given — including the
    // schema instruction, which is invisible to the contract that wrote the prompt.
    sentPayload = {
      system: request.system,
      user: request.messages.map(m => m.content).join('\n\n'),
    }
    // Attach it to the in-flight row too, so a run you are watching can be
    // inspected while it runs rather than only after it lands.
    if (!isPrivate) job.setRequest(sentPayload)
    // Guard the input side before spending a round trip: an oversized prompt
    // either errors at the server or gets silently window-trimmed, and a
    // digest built from a trimmed transcript looks fine but isn't.
    const promptText = [request.system, ...request.messages.map(m => m.content)].join('\n')
    const overflow = checkContextFitBlock(profile, promptText, request.maxTokens ?? 0)
    if (overflow) {
      const error = makeIntelligenceErrorBlock('context-overflow', overflow, from)
      // Recorded, or a run that dies on its own prompt would leave no trace
      // and look like the task simply never ran.
      record({ latencyMs: 0, status: 'error', error, payload: sentPayload })
      return failure(error)
    }

    const response = await askThroughEngineDeathsBlock({
      provider,
      request,
      stop: userCancel.signal,
      timeoutMs: options.timeoutMs ?? REQUEST_TIMEOUT_MS,
      onRetry: job.setRetry,
    })
    const exchange = {
      latencyMs: response.latencyMs,
      finishReason: response.finishReason,
      usage: response.usage,
      payload: { ...sentPayload, reasoning: response.reasoning, response: response.content },
    }

    const answer = readContractAnswerBlock(contract, input, response, from)
    if (!answer.ok) {
      record({ ...exchange, status: 'error', error: answer.error })
      if (answer.error.kind !== 'truncated') return failure(answer.error)
      // The caller is also told which limit it was, and how the fragment begins.
      return failure({
        ...answer.error,
        message: `Output truncated at the ${request.maxTokens}-token stop-limit`,
        details: { rawContent: response.content.slice(0, 400) },
      })
    }

    const { value, meta } = answer.output
    if (!isPrivate) await writeIntelligenceCacheBlock({
      taskId: contract.id,
      cacheKey,
      providerId: provider.id,
      model: response.providerModel,
      generatedAt: new Date().toISOString(),
      valueJson: JSON.stringify({ value, meta }),
    })
    record({
      ...exchange,
      model: response.providerModel,
      status: 'ok',
      cacheHit: false,
      responsePreview: response.content.slice(0, 200),
    })
    return {
      ok: true,
      value,
      meta: { reasoning, ...meta },
      providerId: provider.id,
      model: response.providerModel,
      cacheHit: false,
    }
  } catch (err) {
    const error = mapErrorBlock(err, provider.id, contract.id, model)
    // A run that died by throwing — dropped connection, timeout, an engine
    // that kept crashing — is exactly the run you open the panel to find.
    // Cancels are deliberate and stay out of the record.
    if (error.kind !== 'aborted') {
      record({ latencyMs: performance.now() - runStartedAt, status: 'error', error, payload: sentPayload })
    }
    return failure(error)
  } finally {
    job.dispose()
  }
}

/** Asks unless another window is asking the same: then its answer is waited for, not paid for twice. */
async function askOnceInAllWindows<TInput, TOutputSchema extends SchemaNode>(
  run: ContractRun<TInput, TOutputSchema>,
  stop: AbortSignal,
): Promise<RunContractResult<unknown>> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks
  if (!locks || run.options.onlyThisComputer === true) return askAndRecord(run)
  const name = `ai-question:${run.contract.id}:${run.cacheKey}`
  const askedAt = Date.now()
  const first = await locks.request(name, { ifAvailable: true }, async lock => (lock ? { result: await askAndRecord(run) } : null))
  if (first) return first.result
  try {
    return await locks.request(name, { signal: stop }, async () => {
      const kept = await readIntelligenceCacheBlock(run.contract.id, run.cacheKey, { isFresh: true })
      // Asked for anew, only an answer that came while this one waited will do
      const isNewEnough = !run.options.refresh || (kept !== null && Date.parse(kept.generatedAt) >= askedAt)
      return (isNewEnough ? await readKeptAnswer(run) : null) ?? askAndRecord(run)
    })
  } catch (err) {
    return failure(mapErrorBlock(err, run.provider.id, run.contract.id, run.model))
  }
}

/** A question on its way, and how many wait for it. It is stopped when the last of them has gone. */
interface SharedRun {
  queueKey: string
  stop: AbortController
  waiting: number
}
const sharedRuns = new Map<string, SharedRun>()
let sharedRunCount = 0

/** The question by its own words: a contract's key can name an article and its length, and miss that it was rewritten. */
async function uselessPlace<TInput, TOutputSchema extends SchemaNode>(
  { contract, input, provider, model, profile, cacheKey }: ContractRun<TInput, TOutputSchema>,
): Promise<UselessAnswerPlaceBlock> {
  const { system, messages } = contract.buildRequest(input, { model })
  // And by what else can change the answer. With other room for the text it may fit, or end.
  const key = `${await hashInputBlock({ system, messages, cacheKey, contextWindow: profile.contextWindow })}|${model}`
  return { taskId: contract.id, key, providerId: provider.id, model }
}

/** The shared answer, or that this caller stopped waiting: the others who asked the same still get theirs. */
function waitForShared(
  jobKey: string,
  shared: SharedRun,
  answer: Promise<RunContractResult<unknown>>,
  signal: AbortSignal | undefined,
  whenStopped: (reason: unknown) => RunContractFailure,
): Promise<RunContractResult<unknown>> {
  shared.waiting += 1
  if (!signal) return answer
  return new Promise((resolve, reject) => {
    const leave = () => {
      resolve(whenStopped(signal.reason))
      shared.waiting -= 1
      if (shared.waiting > 0) return
      // Whoever asks from now on asks anew, not for an answer that is being stopped.
      if (sharedRuns.get(jobKey) === shared) sharedRuns.delete(jobKey)
      if (!cancelQueuedIntelligenceJobBlock(shared.queueKey)) shared.stop.abort(new DOMException('Stopped', 'AbortError'))
    }
    signal.addEventListener('abort', leave, { once: true })
    void answer.then(resolve, reject).finally(() => signal.removeEventListener('abort', leave))
  })
}

export async function runContract<TInput, TOutputSchema extends SchemaNode>(
  contract: Contract<TInput, TOutputSchema>,
  input: TInput,
  options: RunContractOptions = {},
): Promise<RunContractResult<ReturnType<NonNullable<typeof contract.finalize>> extends { value: infer V } | null ? V : Infer<TOutputSchema>>> {
  type Value = ReturnType<NonNullable<typeof contract.finalize>> extends { value: infer V } | null ? V : Infer<TOutputSchema>

  const isPrivate = options.onlyThisComputer === true
  const target = await resolveRunTarget(contract.id, options)
  if ('ok' in target) return target
  const { provider, model, profile } = target
  const disableReasoning = resolveDisableReasoningBlock(profile, provider.id, options.scope)

  // The key spans task + input + prompt version + model + reasoning
  // state so any of those changing invalidates automatically. Reasoning is in
  // the key because toggling thinking changes the answer, not just its cost.
  const inputHash = contract.cacheKey
    ? contract.cacheKey(input)
    : await hashInputBlock(input)
  const cacheKey = `${inputHash}|v${contract.promptVersion}|${model}|r${disableReasoning === false ? 'on' : 'off'}`
  const subject = isPrivate ? {} : describeSubjectBlock(input)
  const run: ContractRun<TInput, TOutputSchema> = {
    contract, input, options, provider, model, profile, disableReasoning, cacheKey, subject,
  }
  if (!options.refresh && !isPrivate) {
    const kept = await readKeptAnswer(run)
    if (kept) return kept as RunContractSuccess<Value>
  }

  // The same question asked the ordinary way is another job: it may go elsewhere.
  const jobKey = `${contract.id}:${cacheKey}${isPrivate ? ':here' : ''}`
  const place = isPrivate ? null : await uselessPlace(run)
  // Until the text or the model changes, or a person asks.
  const useless = place && !options.refresh && options.priority !== 'interactive' ? await readUselessAnswerBlock(place) : null
  if (useless) return failure(useless)
  const whenStopped = (reason: unknown) => failure(reason instanceof DOMException
    ? mapErrorBlock(reason, provider.id, contract.id, model)
    : makeIntelligenceErrorBlock('aborted', 'Cancelled', { providerId: provider.id, taskId: contract.id, model }))
  if (options.signal?.aborted) return whenStopped(options.signal.reason)

  ensureEngineMonitorBlock()
  let shared = sharedRuns.get(jobKey)
  if (!shared) {
    sharedRunCount += 1
    shared = { queueKey: `${jobKey}#${sharedRunCount}`, stop: new AbortController(), waiting: 0 }
    sharedRuns.set(jobKey, shared)
  }
  const mine = shared
  run.options = { ...options, signal: mine.stop.signal }
  // For a question on its way this gives the same answer, and moves it up when a person waits for it.
  const answer = enqueueIntelligenceJobBlock<RunContractResult<unknown>>(mine.queueKey, async () => {
    try {
      const result = await askOnceInAllWindows(run, mine.stop.signal)
      if (place) await rememberIfUselessBlock(place, result.ok ? null : result.error)
      return result
    } finally {
      if (sharedRuns.get(jobKey) === mine) sharedRuns.delete(jobKey)
    }
  }, {
    taskId: contract.id,
    model,
    providerId: provider.id,
    // The input, not the prompt — the prompt does not exist until the job runs.
    inputPreview: isPrivate ? undefined : previewInputBlock(input),
    ...subject,
    priority: options.priority,
    promptTokens: estimateInputTokensBlock(input),
    // Cancelling a queued job settles as an ordinary aborted failure, so call
    // sites that only check `ok` do not see a thrown error.
    onCancel: () => {
      if (sharedRuns.get(jobKey) === mine) sharedRuns.delete(jobKey)
      return failure(makeIntelligenceErrorBlock('aborted', 'Cancelled while queued', {
        providerId: provider.id,
        taskId: contract.id,
        model,
      }))
    },
  })
  return waitForShared(jobKey, mine, answer, options.signal, whenStopped) as Promise<RunContractResult<Value>>
}

export async function availability(providerId?: ProviderId) {
  const provider = resolveProviderBlock(providerId)
  return provider.availability()
}

export async function diagnose(): Promise<DiagnosticsSnapshot> {
  const providers = await Promise.all(
    listProvidersBlock().map(async p => {
      const av = await p.availability().catch(() => ({ available: false, defaultModel: null, details: {}, reason: 'probe failed' }))
      return {
        id: p.id,
        configured: p.isConfigured(),
        available: av.available,
        defaultModel: av.defaultModel,
        details: av.details,
        reason: av.reason,
      }
    }),
  )
  const { readDefaultProviderBlock } = await import('@/services/lego_blocks/integrations/intelligence/providerRegistryBlock')
  return { defaultProvider: readDefaultProviderBlock(), providers }
}

// ---------- helpers ----------

/** That it ran, for how long and how it ended; none of what was asked or answered, which an error can repeat. */
function withoutWordsBlock({ payload: _payload, responsePreview: _response, requestPreview: _request, error, ...entry }: TelemetryRecord): TelemetryRecord {
  return { ...entry, ...(error ? { error: { kind: error.kind, message: 'Its words are not kept: it was asked only on this computer.' } } : {}) }
}

function failure(error: IntelligenceError): RunContractFailure {
  return { ok: false, error }
}

function mapErrorBlock(err: unknown, providerId: string, taskId: string, model: string): IntelligenceError {
  if (err instanceof DOMException) {
    if (err.name === 'AbortError') {
      return makeIntelligenceErrorBlock('aborted', 'Cancelled', { providerId, taskId, model })
    }
    if (err.name === 'TimeoutError') {
      return makeIntelligenceErrorBlock('timeout', 'Request timed out', { providerId, taskId, model })
    }
  }
  if (err && typeof err === 'object' && 'engineCrash' in err) {
    return makeIntelligenceErrorBlock('engine-crashed', err instanceof Error ? err.message : String(err), {
      providerId,
      taskId,
      model,
      details: (err as { engineCrash: Record<string, unknown> }).engineCrash,
    })
  }
  if (err && typeof err === 'object' && 'isAboutQuestion' in err) {
    return makeIntelligenceErrorBlock('empty-content', err instanceof Error ? err.message : String(err), { providerId, taskId, model })
  }
  if (err && typeof err === 'object' && 'httpStatus' in err) {
    return makeIntelligenceErrorBlock('http-error', err instanceof Error ? err.message : String(err), {
      providerId,
      taskId,
      model,
      httpStatus: (err as { httpStatus?: number }).httpStatus,
    })
  }
  return makeIntelligenceErrorBlock('provider-unreachable', err instanceof Error ? err.message : String(err), {
    providerId,
    taskId,
    model,
  })
}
