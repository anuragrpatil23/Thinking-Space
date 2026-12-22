// The one place that decides a local model's settings: which model answers, how much it reads,
// whether it thinks, what it can do, and who said so. Every AI call and every screen asks here.
//
// Nothing polls. It is asked before a request, when a screen that shows it opens, and after a
// refusal; what was heard is good for a minute. The engine monitor forgets the server's list
// when the engine comes back or changes its model, so a switch is seen without a restart.

import { localAiServerBlock, requestAiBlock, startAiKeysBlock } from '@/services/lego_blocks/integrations/aiKeysClientBlock'
import {
  forgetEngineStateBlock,
  getEngineStateBlock,
  refreshEngineStateBlock,
  subscribeEngineStateBlock,
} from '@/services/lego_blocks/integrations/intelligence/engineMonitorBlock'
import { ANY_LOCAL_MODEL, shortAiModelNameBlock } from '@/services/lego_blocks/units/aiModelNameBlock'
import {
  describeEngineStateBlock,
  isEngineDispatchableBlock,
  probeEngineStateBlock,
  type EngineStateBlock,
} from '@/services/lego_blocks/units/intelligence/engineStatusBlock'
import {
  localModelNoticesBlock,
  pickLocalModelBlock,
  resolveLocalModelProfileBlock,
  type AvailableLocalModelBlock,
  type LocalModelFactsBlock,
  type LocalModelNoticeBlock,
  type LocalModelSourcesBlock,
} from '@/services/lego_blocks/units/intelligence/localModelProfileBlock'
import type { ModelProfile } from '@/services/lego_blocks/units/intelligence/modelProfileBlock'
import {
  engineNameBlock,
  invalidateServerProfileBlock,
  normalizeBaseUrlBlock,
  peekServerProfileBlock,
  probeServerProfileBlock,
  type ServerProfile,
} from '@/services/lego_blocks/units/intelligence/serverProfileBlock'

const HEARD_FOR_MS = 60_000

export interface LocalModelBlock {
  /** A local server is set up. */
  saved: boolean
  baseUrl: string
  /** Whether it answers; null when it was not asked yet. */
  up: boolean | null
  engine: EngineStateBlock
  /** The program that runs the model, when it says: "oMLX". */
  engineName: string | null
  /** The model chosen, or null for "whatever is loaded". */
  savedModel: string | null
  /** The model that is loaded, when the server or its supervisor says. */
  loadedModel: string | null
  /** The models that could be used, the loaded one marked: the supervisor's list, else the server's own. */
  available: AvailableLocalModelBlock[]
  /** The model a request goes to. */
  model: string | null
  profile: ModelProfile
  sources: LocalModelSourcesBlock
  /** The model's own maximum, when the server says and it is more than the app plans for. */
  largerWindow: number | null
  /** Whether the server has a switch for thinking. */
  canSwitchThinking: boolean
  /** What is off, in plain lines. */
  notices: LocalModelNoticeBlock[]
  /** What the server said of itself; null when it did not answer. */
  server: ServerProfile | null
  /** Nothing is known of the server now: the engine came back or changed its model since it was asked. */
  unasked: boolean
}

const chosen = (model: string | null | undefined) => {
  const name = model?.trim()
  return name && name !== ANY_LOCAL_MODEL ? name : null
}

function awayLine(engine: EngineStateBlock): string | undefined {
  if (engine.kind === 'unknown' || engine.kind === 'down' || isEngineDispatchableBlock(engine.kind)) return undefined
  const { label, detail } = describeEngineStateBlock(engine)
  return `The engine is ${label.toLowerCase()}${detail ? `: ${detail}` : ''}.`
}

function build(requested: string | null | undefined, engine: EngineStateBlock, server: ServerProfile | null | undefined, draft: boolean): LocalModelBlock {
  const saved = localAiServerBlock(draft)
  const savedModel = chosen(requested) ?? chosen(saved.model)
  const supervisorModel = engine.source === 'supervisor' ? engine.model ?? null : null
  const { loaded, model } = pickLocalModelBlock({ wanted: savedModel, supervisorModel, listed: server?.models ?? [] })
  const facts: LocalModelFactsBlock = model
    ? { ...server?.facts[model], ...(model === supervisorModel ? engine.modelFacts : {}) }
    : {}
  const { profile, sources } = resolveLocalModelProfileBlock(model ?? '', {
    supportsTools: server?.supportsTools ?? false,
    supportsJsonSchema: server?.supportsJsonSchema ?? false,
  }, facts)
  const up = engine.kind === 'unknown' ? (server === undefined ? null : !!server) : isEngineDispatchableBlock(engine.kind)
  return {
    saved: saved.saved,
    baseUrl: saved.baseUrl ? normalizeBaseUrlBlock(saved.baseUrl) : '',
    up,
    engine,
    engineName: engineNameBlock(engine.engineName) ?? server?.engineName ?? null,
    savedModel,
    loadedModel: loaded,
    available: (engine.availableModels ?? (server?.models ?? []).map(id => ({ id }))).map(item => ({ ...item, loaded: item.id === loaded })),
    model,
    profile,
    sources,
    largerWindow: facts.contextWindow && facts.contextWindow > profile.contextWindow ? facts.contextWindow : null,
    canSwitchThinking: server?.reasoningToggleLocation === 'top-level',
    notices: localModelNoticesBlock({
      saved: saved.saved,
      up,
      awayLine: awayLine(engine),
      listRefused: server === null,
      savedModel,
      loadedModel: loaded,
      model,
      basis: profile.basis,
      contextWindow: profile.contextWindow,
      contextSource: sources.contextWindow,
      isFallback: engine.isFallback ?? false,
    }),
    server: server ?? null,
    unasked: server === undefined,
  }
}

/** As last heard, at once. `requested` is a model chosen for this use, instead of the saved one. */
export function currentLocalModelBlock(requested?: string | null, engine = getEngineStateBlock()): LocalModelBlock {
  const { baseUrl } = localAiServerBlock()
  return build(requested, engine, baseUrl ? peekServerProfileBlock(baseUrl) : undefined, false)
}

export interface AskLocalModelBlock {
  requested?: string | null
  /** The server Settings is trying, not the saved one. */
  draft?: boolean
  /** Ask again even when it answered within the last minute. */
  force?: boolean
}

/** Asked now, unless the server answered within the last minute. Never rejects: a server that is away is an answer. */
export async function askLocalModelBlock({ requested, draft = false, force = false }: AskLocalModelBlock = {}): Promise<LocalModelBlock> {
  await startAiKeysBlock()
  const saved = localAiServerBlock(draft)
  if (!saved.saved) return build(requested, getEngineStateBlock(), undefined, draft)
  const known = getEngineStateBlock()
  const old = force || Date.now() - known.checkedAt > HEARD_FOR_MS
  const [engine, server] = await Promise.all([
    // The monitor watches the saved server; one being tried is asked on its own.
    draft ? probeEngineStateBlock(saved.baseUrl, false) : old ? refreshEngineStateBlock() : known,
    probeServerProfileBlock(saved.baseUrl, signal => requestAiBlock({ route: 'local-models', draft }, signal), draft || force),
  ])
  if (!draft) for (const fn of listeners) fn()
  return build(requested, engine, server, draft)
}

const listeners = new Set<() => void>()

export function subscribeLocalModelBlock(fn: () => void): () => void {
  listeners.add(fn)
  const offEngine = subscribeEngineStateBlock(fn)
  return () => {
    listeners.delete(fn)
    offEngine()
  }
}

/** The saved server changed: nothing heard from the old one counts. */
export function forgetLocalServerBlock(): void {
  invalidateServerProfileBlock()
  forgetEngineStateBlock()
}

/** The fields that turn a model's thinking on or off; none when it does not think or the server has no switch. */
export function localThinkingFieldsBlock(local: LocalModelBlock, think: boolean): Record<string, unknown> {
  if (!local.canSwitchThinking || !local.profile.hasReasoningMode) return {}
  return { chat_template_kwargs: { enable_thinking: think }, enable_thinking: think }
}

const statusOf = (error: unknown) => {
  const { httpStatus, status } = (error ?? {}) as { httpStatus?: number; status?: number }
  return httpStatus ?? status
}

/**
 * Sends to the model that is loaded. When the server says it has no such model (it was switched
 * since it was last asked), asks again which one it has and sends once more to that.
 */
export async function sendToLocalModelBlock<T>(ask: AskLocalModelBlock, send: (local: LocalModelBlock) => Promise<T>): Promise<T> {
  const local = await askLocalModelBlock(ask)
  try {
    return await send(local)
  } catch (error) {
    if (statusOf(error) !== 404) throw error
    const now = await askLocalModelBlock({ ...ask, force: true })
    if (now.model && now.model !== local.model) return send(now)
    const name = local.model ? shortAiModelNameBlock(local.model) : 'a model'
    throw Object.assign(
      new Error(`The local server does not have ${name}. Load it there, or choose another in Settings, under Accounts.`),
      { httpStatus: 404, cause: error },
    )
  }
}
