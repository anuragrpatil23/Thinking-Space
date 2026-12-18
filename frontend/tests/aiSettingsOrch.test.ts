import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resolveAiSelectionOrch } from '@/services/orchestrators/aiSettingsOrch'
import {
  readAiSettingsBlock,
  resolveAiProviderForScopeBlock,
  resolveAiModelForScopeProviderBlock,
  resolveAiModelForProviderBlock,
  setSelectedAiModelBlock,
  setSelectedAiProviderForScopeBlock,
  setSelectedAiModelForScopeBlock,
  setSelectedAiProviderBlock,
} from '@/services/lego_blocks/integrations/aiSettingsBlock'

const listProvidersBlockMock = vi.fn()

vi.mock('@/services/lego_blocks/integrations/aiProviderBlock', async () => {
  const actual = await vi.importActual<typeof import('@/services/lego_blocks/integrations/aiProviderBlock')>(
    '@/services/lego_blocks/integrations/aiProviderBlock',
  )
  return {
    ...actual,
    listProvidersBlock: (...args: unknown[]) => listProvidersBlockMock(...args),
  }
})

function installLocalStorageMock(): void {
  const store = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value) },
      removeItem: (key: string) => { store.delete(key) },
      clear: () => { store.clear() },
      key: (index: number) => [...store.keys()][index] ?? null,
      get length() { return store.size },
    },
  })
}

describe('aiSettingsOrch', () => {
  beforeEach(() => {
    installLocalStorageMock()
    localStorage.clear()
    listProvidersBlockMock.mockReset()
  })

  it('resolves selected provider/model from persisted settings', async () => {
    setSelectedAiProviderBlock('opensource-ai')
    setSelectedAiModelBlock('opensource-ai', 'gpt-5-codex')

    listProvidersBlockMock.mockResolvedValue([
      { provider: 'opensource-ai', available: true, label: 'Open Source AI', model: 'gpt-5.3-codex', models: ['gpt-5.3-codex', 'gpt-5-codex'] },
      { provider: 'claude', available: true, label: 'Claude', model: 'claude-sonnet-4-5-20250929', models: ['claude-sonnet-4-5-20250929'] },
      { provider: 'openai-codex', available: true, label: 'Codex', model: 'gpt-5.3-codex', models: ['gpt-5.3-codex'] },
      { provider: 'azure-gpt', available: true, label: 'Azure GPT', model: 'gpt-5', models: ['gpt-5'] },
    ])

    const selection = await resolveAiSelectionOrch()
    expect(selection?.provider).toBe('opensource-ai')
    expect(selection?.model).toBe('gpt-5-codex')
  })

  it('falls back to available provider when configured provider is unavailable', async () => {
    setSelectedAiProviderBlock('claude')

    listProvidersBlockMock.mockResolvedValue([
      { provider: 'opensource-ai', available: false, label: 'Open Source AI', model: 'gpt-5.3-codex', models: ['gpt-5.3-codex'] },
      { provider: 'claude', available: false, label: 'Claude', model: 'claude-sonnet-4-5-20250929', models: ['claude-sonnet-4-5-20250929'] },
      { provider: 'openai-codex', available: false, label: 'Codex', model: 'gpt-5.3-codex', models: ['gpt-5.3-codex'] },
      { provider: 'azure-gpt', available: true, label: 'Azure GPT', model: 'gpt-5', models: ['gpt-5'] },
    ])

    const selection = await resolveAiSelectionOrch()
    expect(selection?.provider).toBe('azure-gpt')
    expect(selection?.model).toBe('gpt-5')
    expect(readAiSettingsBlock().selectedProvider).toBe('azure-gpt')
  })

  it('stores explicit model overrides while resolving', async () => {
    listProvidersBlockMock.mockResolvedValue([
      { provider: 'opensource-ai', available: true, label: 'Open Source AI', model: 'gpt-5.3-codex', models: ['gpt-5.3-codex', 'gpt-5-codex'] },
      { provider: 'claude', available: false, label: 'Claude', model: 'claude-sonnet-4-5-20250929', models: ['claude-sonnet-4-5-20250929'] },
      { provider: 'openai-codex', available: false, label: 'Codex', model: 'gpt-5.3-codex', models: ['gpt-5.3-codex'] },
      { provider: 'azure-gpt', available: false, label: 'Azure GPT', model: 'gpt-5', models: ['gpt-5'] },
    ])

    const selection = await resolveAiSelectionOrch({ provider: 'opensource-ai', model: 'gpt-5-codex' })
    expect(selection?.provider).toBe('opensource-ai')
    expect(selection?.model).toBe('gpt-5-codex')
    expect(resolveAiModelForProviderBlock('opensource-ai')).toBe('gpt-5-codex')
  })

  it('supports per-scope model overrides with fallback to provider default', async () => {
    setSelectedAiProviderBlock('opensource-ai')
    setSelectedAiModelBlock('opensource-ai', 'gpt-5.3-codex')
    setSelectedAiModelForScopeBlock('new_thought', 'opensource-ai', 'gpt-5-codex')

    listProvidersBlockMock.mockResolvedValue([
      { provider: 'opensource-ai', available: true, label: 'Open Source AI', model: 'gpt-5.3-codex', models: ['gpt-5.3-codex', 'gpt-5-codex'] },
      { provider: 'claude', available: false, label: 'Claude', model: 'claude-sonnet-4-5-20250929', models: ['claude-sonnet-4-5-20250929'] },
      { provider: 'openai-codex', available: false, label: 'Codex', model: 'gpt-5.3-codex', models: ['gpt-5.3-codex'] },
      { provider: 'azure-gpt', available: false, label: 'Azure GPT', model: 'gpt-5', models: ['gpt-5'] },
    ])

    const scoped = await resolveAiSelectionOrch({ scope: 'new_thought' })
    const global = await resolveAiSelectionOrch({ scope: 'chat' })

    expect(scoped?.provider).toBe('opensource-ai')
    expect(scoped?.model).toBe('gpt-5-codex')
    expect(global?.model).toBe('gpt-5.3-codex')
    expect(resolveAiModelForScopeProviderBlock('new_thought', 'opensource-ai')).toBe('gpt-5-codex')
    expect(resolveAiModelForScopeProviderBlock('chat', 'opensource-ai')).toBe('gpt-5.3-codex')

    setSelectedAiModelForScopeBlock('new_thought', 'opensource-ai', '')
    expect(resolveAiModelForScopeProviderBlock('new_thought', 'opensource-ai')).toBe('gpt-5.3-codex')
    expect(readAiSettingsBlock().selectedProvider).toBe('opensource-ai')
  })

  it('supports per-scope provider override with global fallback', async () => {
    setSelectedAiProviderBlock('opensource-ai')
    setSelectedAiModelBlock('opensource-ai', 'gpt-5.3-codex')
    setSelectedAiModelBlock('claude', 'claude-sonnet-4-5-20250929')
    setSelectedAiProviderForScopeBlock('new_thought', 'claude')

    listProvidersBlockMock.mockResolvedValue([
      { provider: 'opensource-ai', available: true, label: 'Open Source AI', model: 'gpt-5.3-codex', models: ['gpt-5.3-codex'] },
      { provider: 'claude', available: true, label: 'Claude', model: 'claude-sonnet-4-5-20250929', models: ['claude-sonnet-4-5-20250929'] },
      { provider: 'openai-codex', available: false, label: 'Codex', model: 'gpt-5.3-codex', models: ['gpt-5.3-codex'] },
      { provider: 'azure-gpt', available: false, label: 'Azure GPT', model: 'gpt-5', models: ['gpt-5'] },
    ])

    const newThoughtSelection = await resolveAiSelectionOrch({ scope: 'new_thought' })
    const chatSelection = await resolveAiSelectionOrch({ scope: 'chat' })

    expect(newThoughtSelection?.provider).toBe('claude')
    expect(newThoughtSelection?.model).toBe('claude-sonnet-4-5-20250929')
    expect(chatSelection?.provider).toBe('opensource-ai')
    expect(chatSelection?.model).toBe('gpt-5.3-codex')
    expect(resolveAiProviderForScopeBlock('new_thought')).toBe('claude')

    setSelectedAiProviderForScopeBlock('new_thought', null)

    const resetSelection = await resolveAiSelectionOrch({ scope: 'new_thought' })
    expect(resetSelection?.provider).toBe('opensource-ai')
    expect(resolveAiProviderForScopeBlock('new_thought')).toBeNull()
  })
})
