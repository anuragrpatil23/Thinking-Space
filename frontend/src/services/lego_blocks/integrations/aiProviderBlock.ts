/**
 * AI provider abstraction — credential sourcing per platform.
 *
 * Electron: reads credentials via IPC (Keychain / az CLI).
 * Capacitor: reads locally saved API-key logins.
 * Web: no AI. The web app is for seeing a change, and AI runs only in the apps (the Python backend
 *   that once carried it from the browser was removed, 2026-12-18).
 * `codex-cli` only ever ran through that backend, so it is never available now.
 */

import { isCapacitorNative, isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import {
  getManualAzureCredentialsBlock,
  getManualClaudeApiKeyBlock,
  getManualOpenSourceAiCredentialsBlock,
  getManualOpenAiApiKeyBlock,
} from '@/services/lego_blocks/integrations/aiCredentialStoreBlock'
import {
  getNativeClaudeOauthCredentialsBlock,
  getNativeCodexOauthCredentialsBlock,
} from '@/services/lego_blocks/integrations/aiOauthCredentialStoreBlock'
import { aiDebugBlock } from '@/services/lego_blocks/units/aiDebugBlock'

// ── Types ──

export type AiProvider = 'opensource-ai' | 'claude' | 'openai-codex' | 'codex-cli' | 'azure-gpt'

export interface AiProviderStatus {
  provider: AiProvider
  available: boolean
  label: string
  model: string
  models: string[]
}

export const AI_PROVIDER_ORDER: AiProvider[] = ['opensource-ai', 'codex-cli', 'claude', 'openai-codex', 'azure-gpt']

const PROVIDER_LABELS: Record<AiProvider, string> = {
  'opensource-ai': 'Open Source AI',
  claude: 'Claude',
  'openai-codex': 'Codex',
  'codex-cli': 'Codex CLI',
  'azure-gpt': 'Azure GPT',
}

const PROVIDER_MODELS: Record<AiProvider, string[]> = {
  'opensource-ai': ['local-model'],
  claude: ['claude-sonnet-4-5-20250929'],
  'openai-codex': ['gpt-5.3-codex', 'gpt-5-codex'],
  'codex-cli': ['gpt-5.3-codex', 'gpt-5-codex'],
  'azure-gpt': ['gpt-5'],
}

type ProviderAvailabilityMap = Partial<Record<AiProvider, boolean>>

type ProviderMetadataMap = Partial<Record<AiProvider, {
  label?: string
  model?: string
}>>

export interface ClaudeCredentials {
  accessToken: string
  refreshToken: string
  expiresAt: string
}

export interface CodexCredentials {
  accessToken: string
  refreshToken: string
  expiresAt: string
  accountId?: string
}

export interface AzureCredentials {
  accessToken: string
  expiresOn: string
}

export function isAiProvider(value: unknown): value is AiProvider {
  return value === 'opensource-ai'
    || value === 'claude'
    || value === 'openai-codex'
    || value === 'codex-cli'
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

function readLocalCredentialAvailabilityBlock(): ProviderAvailabilityMap {
  const manualOpenSourceAi = !!getManualOpenSourceAiCredentialsBlock()?.baseUrl
  const manualClaude = !!getManualClaudeApiKeyBlock()
  const manualCodex = !!getManualOpenAiApiKeyBlock()
  const manualAzure = !!getManualAzureCredentialsBlock()
  const oauthClaude = !!getNativeClaudeOauthCredentialsBlock()
  const oauthCodex = !!getNativeCodexOauthCredentialsBlock()

  return {
    'opensource-ai': manualOpenSourceAi,
    claude: manualClaude || oauthClaude,
    'openai-codex': manualCodex || oauthCodex,
    'azure-gpt': manualAzure,
  }
}

async function readElectronCredentialAvailabilityBlock(): Promise<ProviderAvailabilityMap> {
  if (!isElectron()) return {}
  const api = (
    typeof window !== 'undefined'
      ? window.electronAPI
      : (globalThis as typeof globalThis & { electronAPI?: Window['electronAPI'] }).electronAPI
  )
  if (!api) return {}

  const [claude, codex, azure] = await Promise.all([
    api.aiGetClaudeCredentials().then(Boolean).catch(() => false),
    api.aiGetCodexCredentials().then(Boolean).catch(() => false),
    api.aiGetAzureCredentials().then(Boolean).catch(() => false),
  ])

  return {
    claude,
    'openai-codex': codex,
    'azure-gpt': azure,
  }
}

// ── Credential cache (Electron only) ──

let _claudeCache: ClaudeCredentials | null = null
let _codexCache: CodexCredentials | null = null
let _azureCache: { creds: AzureCredentials; fetchedAt: number } | null = null

const AZURE_CACHE_TTL_MS = 10 * 60 * 1000 // 10 minutes
const TOKEN_EXPIRY_BUFFER_MS = 60_000

// ── Electron credential helpers ──

function parseExpiresAt(value: string): number {
  if (!value) return NaN
  // Handle numeric strings (ms timestamps) that slipped through
  if (/^\d+$/.test(value)) return Number(value)
  return new Date(value).getTime()
}

function isTokenExpired(expiresAt: string, bufferMs = TOKEN_EXPIRY_BUFFER_MS): boolean {
  const ts = parseExpiresAt(expiresAt)
  // If we can't parse the expiry, assume expired to force refresh
  if (isNaN(ts)) return true
  return Date.now() >= ts - bufferMs
}

export async function getClaudeCredentialsBlock(): Promise<ClaudeCredentials | null> {
  if (!isElectron()) return null
  const api = window.electronAPI!

  // Return cached if not expired
  if (_claudeCache) {
    if (!isTokenExpired(_claudeCache.expiresAt)) return _claudeCache
    if (_claudeCache.refreshToken) {
      try {
        _claudeCache = await api.aiRefreshClaudeToken(_claudeCache.refreshToken)
        return _claudeCache
      } catch {
        _claudeCache = null
      }
    }
    _claudeCache = null
  }

  // Fresh read
  const creds = await api.aiGetClaudeCredentials()
  if (!creds) return null

  // Check if token expired and needs refresh
  if (isTokenExpired(creds.expiresAt)) {
    if (!creds.refreshToken) return null
    try {
      _claudeCache = await api.aiRefreshClaudeToken(creds.refreshToken)
      return _claudeCache
    } catch {
      // Token expired and refresh failed
      return null
    }
  }

  _claudeCache = creds
  return creds
}

export async function getCodexCredentialsBlock(): Promise<CodexCredentials | null> {
  if (!isElectron()) return null
  const api = window.electronAPI!

  // Return cached if not expired
  if (_codexCache) {
    if (!isTokenExpired(_codexCache.expiresAt)) return _codexCache
    try {
      _codexCache = await api.aiRefreshCodexToken(_codexCache.refreshToken)
      return _codexCache
    } catch {
      _codexCache = null
    }
  }

  // Fresh read
  const creds = await api.aiGetCodexCredentials()
  if (!creds) return null

  // Check if token expired and needs refresh
  if (isTokenExpired(creds.expiresAt)) {
    try {
      _codexCache = await api.aiRefreshCodexToken(creds.refreshToken)
      return _codexCache
    } catch {
      return null
    }
  }

  _codexCache = creds
  return creds
}

export async function getAzureCredentialsBlock(): Promise<AzureCredentials | null> {
  if (!isElectron()) return null

  // Return cached if fresh
  if (_azureCache && Date.now() - _azureCache.fetchedAt < AZURE_CACHE_TTL_MS) {
    const expiresOn = new Date(_azureCache.creds.expiresOn).getTime()
    if (Date.now() < expiresOn - 60_000) return _azureCache.creds
  }

  const creds = await window.electronAPI!.aiGetAzureCredentials()
  if (!creds) return null

  _azureCache = { creds, fetchedAt: Date.now() }
  return creds
}

// ── Provider listing ──

export async function listProvidersBlock(): Promise<AiProviderStatus[]> {
  if (!isElectron() && !isCapacitorNative()) {
    const rows = toProviderStatusRows({})
    aiDebugBlock('provider_status_rows_web_none', { rows: rows.length })
    return rows
  }
  const localAvailability = readLocalCredentialAvailabilityBlock()
  const electronAvailability = await readElectronCredentialAvailabilityBlock()
  const rows = toProviderStatusRows({
    'opensource-ai': !!localAvailability['opensource-ai'],
    'codex-cli': false,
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
