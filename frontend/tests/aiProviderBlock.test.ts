import { beforeEach, describe, expect, it, vi } from 'vitest'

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

describe('aiProviderBlock', () => {
  beforeEach(() => {
    vi.resetModules()
    installLocalStorageMock()
    localStorage.clear()
    Object.defineProperty(globalThis, 'electronAPI', {
      configurable: true,
      value: undefined,
    })
  })

  it('uses manual credentials for Capacitor-native provider availability', async () => {
    vi.doMock('@/services/lego_blocks/integrations/fsBlock', () => ({
      isElectron: () => false,
      isCapacitorNative: () => true,
    }))

    const credentials = await import('@/services/lego_blocks/integrations/aiCredentialStoreBlock')
    credentials.setManualClaudeCredentialsBlock('claude-key')
    credentials.setManualOpenAiCredentialsBlock('openai-key')
    credentials.setManualAzureCredentialsBlock({ apiKey: 'azure-key' })

    const { listProvidersBlock } = await import('@/services/lego_blocks/integrations/aiProviderBlock')
    const providers = await listProvidersBlock()
    const byProvider = new Map(providers.map((item) => [item.provider, item.available]))

    expect(byProvider.get('claude')).toBe(true)
    expect(byProvider.get('openai-codex')).toBe(true)
    expect(byProvider.get('azure-gpt')).toBe(true)
    expect(byProvider.get('codex-cli')).toBe(false)
  })

  it('uses imported OAuth credentials for Capacitor-native provider availability', async () => {
    vi.doMock('@/services/lego_blocks/integrations/fsBlock', () => ({
      isElectron: () => false,
      isCapacitorNative: () => true,
    }))

    const oauth = await import('@/services/lego_blocks/integrations/aiOauthCredentialStoreBlock')
    oauth.writeNativeAiOauthCredentialsBlock({
      claude: {
        accessToken: 'claude-access',
        refreshToken: 'claude-refresh',
        expiresAt: '2026-02-19T00:00:00Z',
      },
      openaiCodex: {
        accessToken: 'codex-access',
        refreshToken: 'codex-refresh',
        expiresAt: '2026-02-19T00:00:00Z',
      },
    })

    const { listProvidersBlock } = await import('@/services/lego_blocks/integrations/aiProviderBlock')
    const providers = await listProvidersBlock()
    const byProvider = new Map(providers.map((item) => [item.provider, item.available]))

    expect(byProvider.get('claude')).toBe(true)
    expect(byProvider.get('openai-codex')).toBe(true)
    expect(byProvider.get('codex-cli')).toBe(false)
  })

  it('lists no AI in the web app, and asks no server', async () => {
    vi.doMock('@/services/lego_blocks/integrations/fsBlock', () => ({
      isElectron: () => false,
      isCapacitorNative: () => false,
    }))
    localStorage.setItem('thinking-space-ai-claude-api-key', 'sk-test')
    const fetchMock = vi.fn()
    ;(globalThis as typeof globalThis & { fetch: typeof fetch }).fetch = fetchMock as unknown as typeof fetch

    const { listProvidersBlock } = await import('@/services/lego_blocks/integrations/aiProviderBlock')
    const providers = await listProvidersBlock()

    expect(providers.length).toBeGreaterThan(0)
    expect(providers.every((item) => !item.available)).toBe(true)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('uses Electron credential reads for availability without requiring token refresh', async () => {
    vi.doMock('@/services/lego_blocks/integrations/fsBlock', () => ({
      isElectron: () => true,
      isCapacitorNative: () => false,
    }))

    const fetchMock = vi.fn()
    ;(globalThis as typeof globalThis & { fetch: typeof fetch }).fetch = fetchMock as unknown as typeof fetch

    const aiRefreshClaudeToken = vi.fn()
    const aiRefreshCodexToken = vi.fn()

    Object.defineProperty(globalThis, 'electronAPI', {
      configurable: true,
      value: {
        isElectron: true,
        aiGetClaudeCredentials: vi.fn().mockResolvedValue({
          accessToken: 'claude-access',
          refreshToken: 'claude-refresh',
          expiresAt: '2026-02-21T00:00:00Z',
        }),
        aiGetCodexCredentials: vi.fn().mockResolvedValue({
          accessToken: 'codex-access',
          refreshToken: 'codex-refresh',
          expiresAt: '2026-02-21T00:00:00Z',
        }),
        aiGetAzureCredentials: vi.fn().mockResolvedValue({
          accessToken: 'azure-access',
          expiresOn: '2026-02-21T00:00:00Z',
        }),
        aiRefreshClaudeToken,
        aiRefreshCodexToken,
      },
    })

    const { listProvidersBlock } = await import('@/services/lego_blocks/integrations/aiProviderBlock')
    const providers = await listProvidersBlock()
    const byProvider = new Map(providers.map((item) => [item.provider, item.available]))

    expect(byProvider.get('claude')).toBe(true)
    expect(byProvider.get('openai-codex')).toBe(true)
    expect(byProvider.get('azure-gpt')).toBe(true)
    // Codex CLI ran only through the Python backend, removed 2026-12-18.
    expect(byProvider.get('codex-cli')).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(aiRefreshClaudeToken).not.toHaveBeenCalled()
    expect(aiRefreshCodexToken).not.toHaveBeenCalled()
  })
})
