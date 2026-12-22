/**
 * AI provider abstraction — which AIs this device has a key or a sign-in for.
 *
 * Electron: the saved keys, and the sign-ins of Claude Code, Codex and az; main holds them all.
 * Capacitor: the keys and sign-ins in the Keychain.
 * Web: no AI. The web app is for seeing a change, and AI runs only in the apps (the Python backend
 *   that once carried it from the browser was removed, 2026-12-18).
 */

import { isCapacitorNative, isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { knownAiKeysBlock, readAiKeysBlock, readMachineAiSignInsBlock } from '@/services/lego_blocks/integrations/aiKeysClientBlock'
import { aiDebugBlock } from '@/services/lego_blocks/units/aiDebugBlock'

// ── Types ──

export type AiProvider = 'opensource-ai' | 'claude' | 'openai-codex' | 'azure-gpt'

export interface AiProviderStatus {
  provider: AiProvider
  available: boolean
  label: string
  model: string
  models: string[]
}

export const AI_PROVIDER_ORDER: AiProvider[] = ['opensource-ai', 'claude', 'openai-codex', 'azure-gpt']

const PROVIDER_LABELS: Record<AiProvider, string> = {
  'opensource-ai': 'Open Source AI',
  claude: 'Claude',
  'openai-codex': 'Codex',
  'azure-gpt': 'Azure GPT',
}

const PROVIDER_MODELS: Record<AiProvider, string[]> = {
  'opensource-ai': ['local-model'],
  claude: ['claude-sonnet-4-5-20250929'],
  'openai-codex': ['gpt-5.3-codex', 'gpt-5-codex'],
  'azure-gpt': ['gpt-5'],
}

type ProviderAvailabilityMap = Partial<Record<AiProvider, boolean>>

type ProviderMetadataMap = Partial<Record<AiProvider, {
  label?: string
  model?: string
}>>

export function isAiProvider(value: unknown): value is AiProvider {
  return value === 'opensource-ai'
    || value === 'claude'
    || value === 'openai-codex'
    || value === 'azure-gpt'
}

export function listProviderModelsBlock(provider: AiProvider): string[] {
  return [...PROVIDER_MODELS[provider]]
}

export function defaultProviderModelBlock(provider: AiProvider): string {
  return PROVIDER_MODELS[provider][0]
}

function toProviderStatusRows(
  availability: ProviderAvailabilityMap,
  metadata?: ProviderMetadataMap,
): AiProviderStatus[] {
  return AI_PROVIDER_ORDER.map((provider) => {
    const row = metadata?.[provider]
    const knownModels = listProviderModelsBlock(provider)
    const fallbackModel = defaultProviderModelBlock(provider)
    const model = row?.model || fallbackModel
    const models = model && !knownModels.includes(model) ? [model, ...knownModels] : knownModels
    return {
      provider,
      available: !!availability[provider],
      label: row?.label || PROVIDER_LABELS[provider],
      model,
      models,
    }
  })
}

async function readSavedAvailabilityBlock(): Promise<ProviderAvailabilityMap> {
  const keys = await readAiKeysBlock().catch(knownAiKeysBlock)
  return {
    'opensource-ai': keys.local.saved,
    claude: keys.claude.saved || keys.claudeSignIn,
    'openai-codex': keys.openai.saved || keys.codexSignIn,
    'azure-gpt': keys.azure.saved,
  }
}

async function readMachineAvailabilityBlock(): Promise<ProviderAvailabilityMap> {
  const { claude, codex, azure } = await readMachineAiSignInsBlock()
  return { claude, 'openai-codex': codex, 'azure-gpt': azure }
}

// ── Provider listing ──

export async function listProvidersBlock(): Promise<AiProviderStatus[]> {
  if (!isElectron() && !isCapacitorNative()) {
    const rows = toProviderStatusRows({})
    aiDebugBlock('provider_status_rows_web_none', { rows: rows.length })
    return rows
  }
  const localAvailability = await readSavedAvailabilityBlock()
  const electronAvailability = await readMachineAvailabilityBlock()
  const rows = toProviderStatusRows({
    'opensource-ai': !!localAvailability['opensource-ai'],
    claude: !!localAvailability.claude || !!electronAvailability.claude,
    'openai-codex': !!localAvailability['openai-codex'] || !!electronAvailability['openai-codex'],
    'azure-gpt': !!localAvailability['azure-gpt'] || !!electronAvailability['azure-gpt'],
  })
  aiDebugBlock('provider_status_rows_native_runtime', {
    runtime: isElectron() ? 'electron' : 'capacitor',
    localAvailability,
    electronAvailability,
    rows: rows.map((row) => ({ provider: row.provider, available: row.available, model: row.model })),
  })
  return rows
}
