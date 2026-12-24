// What the app believes about a local model, and why. One order everywhere: what the server
// says, then the table (modelQuirks.json), then the cautious default. Pure: the asking is in
// integrations/intelligence/localModelBlock.ts, which every caller goes through.

import { shortAiModelNameBlock } from '@/services/lego_blocks/units/aiModelNameBlock'
import { resolveModelProfileBlock, type ModelProfile } from '@/services/lego_blocks/units/intelligence/modelProfileBlock'
import { isForwardedModelBlock } from '../../../../../electron/src/lego_blocks/thisComputerBlock'

/** What a server says about a model it runs. A field it leaves out is not said, never "no". */
export interface LocalModelFactsBlock {
  /** The model's own maximum. */
  contextWindow?: number
  /** The longest prompt tried on this computer. */
  contextWindowTested?: number
  thinking?: boolean
  tools?: boolean
  jsonSchema?: boolean
}

export type LocalModelSourceBlock = 'server-tested' | 'server' | 'table' | 'default'

export interface LocalModelSourcesBlock {
  contextWindow: LocalModelSourceBlock
  thinking: LocalModelSourceBlock
  tools: LocalModelSourceBlock
  jsonSchema: LocalModelSourceBlock
}

/** The longest window planned for on a model's own word: a maximum is not proof that it fits in memory. */
const UNTESTED_WINDOW = 131_072

const tokens = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : undefined)
const flag = (value: unknown) => (typeof value === 'boolean' ? value : undefined)

/** Reads the fields from a `/v1/models` entry or the supervisor's `engine`. `max_model_len` is vLLM's name for the first. */
export function parseLocalModelFactsBlock(raw: unknown): LocalModelFactsBlock {
  if (!raw || typeof raw !== 'object') return {}
  const r = raw as Record<string, unknown>
  const facts: LocalModelFactsBlock = {
    contextWindow: tokens(r.context_window) ?? tokens(r.max_model_len),
    contextWindowTested: tokens(r.context_window_tested),
    thinking: flag(r.supports_thinking),
    tools: flag(r.supports_tools),
    jsonSchema: flag(r.supports_json_schema),
  }
  return Object.fromEntries(Object.entries(facts).filter(([, value]) => value !== undefined))
}

/** A model the server could run. */
export interface AvailableLocalModelBlock {
  id: string
  sizeBytes?: number
  loaded: boolean
  /** Whether the server could run it here; undefined when it does not say. */
  loadable?: boolean
  /** Why not, in the server's words. */
  why?: string
}

/** Reads the supervisor's `available_models`; null when it does not send one, which is not the same as none. */
export function parseAvailableModelsBlock(raw: unknown): Omit<AvailableLocalModelBlock, 'loaded'>[] | null {
  if (!Array.isArray(raw)) return null
  return raw.flatMap((item: Record<string, unknown> | null) => {
    const id = typeof item?.id === 'string' ? item.id.trim() : ''
    if (!item || !id) return []
    return [{
      id,
      ...(tokens(item.size_bytes) ? { sizeBytes: tokens(item.size_bytes) } : {}),
      ...(flag(item.can_load) === undefined ? {} : { loadable: flag(item.can_load) }),
      ...(typeof item.why_not === 'string' && item.why_not ? { why: item.why_not } : {}),
    }]
  })
}

/** What the server program can do, whichever model it runs. */
export interface LocalServerAbilitiesBlock {
  supportsTools: boolean
  supportsJsonSchema: boolean
}

export function resolveLocalModelProfileBlock(
  model: string,
  server: LocalServerAbilitiesBlock,
  facts: LocalModelFactsBlock,
): { profile: ModelProfile; sources: LocalModelSourcesBlock } {
  const table = resolveModelProfileBlock(model, 'openai-compat')
  const unlisted = table.basis === 'unlisted'
  const tableSource = unlisted ? 'default' : 'table'
  const sourceOf = (said: boolean | undefined) => (said === undefined ? tableSource : 'server')

  let contextWindow = table.contextWindow
  let contextSource: LocalModelSourceBlock = tableSource
  if (facts.contextWindowTested) {
    contextWindow = facts.contextWindowTested
    contextSource = 'server-tested'
  } else if (facts.contextWindow && (unlisted || facts.contextWindow < contextWindow)) {
    contextWindow = Math.min(facts.contextWindow, UNTESTED_WINDOW)
    contextSource = 'server'
  }

  const hasReasoningMode = facts.thinking ?? table.hasReasoningMode
  // Thinking never takes the half of the window the question needs.
  const room = Math.max(0, Math.floor(contextWindow / 2) - table.maxOutputTokens)
  return {
    profile: {
      ...table,
      contextWindow,
      hasReasoningMode,
      reasoningHeadroomTokens: hasReasoningMode ? Math.min(table.reasoningHeadroomTokens, room) : 0,
      supportsTools: facts.tools ?? (table.supportsTools && server.supportsTools),
      supportsJsonSchema: facts.jsonSchema ?? (table.supportsJsonSchema && server.supportsJsonSchema),
    },
    sources: {
      contextWindow: contextSource,
      thinking: sourceOf(facts.thinking),
      tools: sourceOf(facts.tools),
      jsonSchema: sourceOf(facts.jsonSchema),
    },
  }
}

/**
 * The model that is loaded, when anyone says, and the one a request names. A server that runs one
 * model refuses any other name, so the loaded one is used whatever was saved. A server that lists
 * many and does not say which is loaded may load the one asked for: the choice stands.
 */
export function pickLocalModelBlock({ wanted, supervisorModel, listed }: {
  wanted: string | null
  supervisorModel: string | null
  listed: string[]
}): { loaded: string | null; model: string | null } {
  const loaded = supervisorModel ?? (listed.length === 1 ? listed[0] : null)
  if (!wanted) return { loaded, model: loaded ?? listed.find(id => !isForwardedModelBlock(id)) ?? listed[0] ?? null }
  // Never swapped across that line: a model on this Mac for one on its maker's computers, or back.
  const swap = loaded && !isForwardedModelBlock(loaded) && !isForwardedModelBlock(wanted)
  return { loaded, model: swap ? loaded : wanted }
}

export interface LocalModelNoticeBlock {
  kind: 'off' | 'no-model' | 'refused' | 'other-model' | 'guess' | 'spare'
  text: string
}

/** What is off about the local model, one plain line each. Empty when all is well. */
export function localModelNoticesBlock(local: {
  saved: boolean
  /** null: not asked yet. */
  up: boolean | null
  /** Why it is not taking work, when it says: paused, restarting. */
  awayLine?: string
  /** It would not say which models it has. */
  listRefused?: boolean
  savedModel: string | null
  loadedModel: string | null
  model: string | null
  basis: ModelProfile['basis']
  contextWindow: number
  contextSource: LocalModelSourceBlock
  isFallback: boolean
}): LocalModelNoticeBlock[] {
  if (!local.saved || local.up === null) return []
  if (!local.up) return [{ kind: 'off', text: local.awayLine ?? 'The server is not running.' }]
  if (local.listRefused && !local.loadedModel) return [{ kind: 'refused', text: 'The server is up, but would not say which models it has. Check its key.' }]
  if (!local.model) return [{ kind: 'no-model', text: 'The server has no model loaded.' }]
  const notices: LocalModelNoticeBlock[] = []
  if (local.savedModel && local.loadedModel && local.savedModel !== local.loadedModel) {
    const saved = `The saved model, ${shortAiModelNameBlock(local.savedModel)}, isn’t the one loaded.`
    notices.push({ kind: 'other-model', text: local.model === local.loadedModel ? `${saved} ${shortAiModelNameBlock(local.loadedModel)} answers instead.` : saved })
  }
  if (local.contextSource === 'default' || (local.basis === 'family' && local.contextSource === 'table')) {
    notices.push({ kind: 'guess', text: `${local.basis === 'family' ? 'A newer model than this app knows' : 'Unknown model'}: assuming it reads ${local.contextWindow.toLocaleString('en-US')} tokens.` })
  }
  if (local.isFallback) notices.push({ kind: 'spare', text: 'The usual engine kept failing, so the spare one is running.' })
  return notices
}
