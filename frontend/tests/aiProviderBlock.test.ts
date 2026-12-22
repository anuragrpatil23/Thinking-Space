import { beforeEach, describe, expect, it, vi } from 'vitest'
import { installLocalStorageMock } from './helpers/localStorageMock'

const holding = (status: object, machine = { claude: false, codex: false, azure: false }) =>
  vi.doMock('@/services/lego_blocks/integrations/aiKeysClientBlock', () => ({
    readAiKeysBlock: async () => ({
      claude: { saved: false }, openai: { saved: false }, azure: { saved: false }, local: { saved: false }, claudeSignIn: false, codexSignIn: false, ...status,
    }),
    knownAiKeysBlock: vi.fn(),
    readMachineAiSignInsBlock: async () => machine,
  }))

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

    holding({ claude: { saved: true }, openai: { saved: true }, azure: { saved: true } })

    const { listProvidersBlock } = await import('@/services/lego_blocks/integrations/aiProviderBlock')
    const providers = await listProvidersBlock()
    const byProvider = new Map(providers.map((item) => [item.provider, item.available]))

    expect(byProvider.get('claude')).toBe(true)
    expect(byProvider.get('openai-codex')).toBe(true)
    expect(byProvider.get('azure-gpt')).toBe(true)
  })

  it('uses imported OAuth credentials for Capacitor-native provider availability', async () => {
    vi.doMock('@/services/lego_blocks/integrations/fsBlock', () => ({
      isElectron: () => false,
      isCapacitorNative: () => true,
    }))

    holding({ claudeSignIn: true, codexSignIn: true })

    const { listProvidersBlock } = await import('@/services/lego_blocks/integrations/aiProviderBlock')
    const providers = await listProvidersBlock()
    const byProvider = new Map(providers.map((item) => [item.provider, item.available]))

    expect(byProvider.get('claude')).toBe(true)
    expect(byProvider.get('openai-codex')).toBe(true)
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

  it('counts the sign-ins other programs keep on the Mac', async () => {
    vi.doMock('@/services/lego_blocks/integrations/fsBlock', () => ({
      isElectron: () => true,
      isCapacitorNative: () => false,
    }))

    const fetchMock = vi.fn()
    ;(globalThis as typeof globalThis & { fetch: typeof fetch }).fetch = fetchMock as unknown as typeof fetch

    holding({}, { claude: true, codex: true, azure: true })

    const { listProvidersBlock } = await import('@/services/lego_blocks/integrations/aiProviderBlock')
    const providers = await listProvidersBlock()
    const byProvider = new Map(providers.map((item) => [item.provider, item.available]))

    expect(byProvider.get('claude')).toBe(true)
    expect(byProvider.get('openai-codex')).toBe(true)
    expect(byProvider.get('azure-gpt')).toBe(true)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
