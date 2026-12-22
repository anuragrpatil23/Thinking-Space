import { beforeEach, describe, expect, it, vi } from 'vitest'
import { checkGithubTokenBlock } from '../electron/src/lego_blocks/githubRepoSourceCoreBlock'

// Settings ▸ Connections ▸ GitHub: Save tests the new token before it is kept,
// so a refused one never replaces the token that works.

const NEW = `github_pat_${'n'.repeat(40)}`
const OLD = `github_pat_${'o'.repeat(40)}`

function answer(status: number, url = 'https://api.github.com/user') {
  const calls: Array<{ url: string; auth: string }> = []
  const fetchFn = async (target: string, init: RequestInit) => {
    calls.push({ url: target, auth: String((init.headers as Record<string, string>).Authorization) })
    return { ok: status >= 200 && status < 300, status, url, headers: new Headers() } as Response
  }
  return { fetchFn, calls }
}

describe('checking a GitHub token before it is kept', () => {
  it('passes a token GitHub accepts, asking only api.github.com', async () => {
    const { fetchFn, calls } = answer(200)
    await checkGithubTokenBlock(fetchFn, NEW)
    expect(calls).toEqual([{ url: 'https://api.github.com/user', auth: `Bearer ${NEW}` }])
  })

  it('asks for the first linked repo when there is one', async () => {
    const { fetchFn, calls } = answer(200, 'https://api.github.com/repos/octocat/intro')
    await checkGithubTokenBlock(fetchFn, NEW, { owner: 'octocat', repo: 'intro' })
    expect(calls[0].url).toBe('https://api.github.com/repos/octocat/intro')
  })

  it('refuses in plain words', async () => {
    await expect(checkGithubTokenBlock(answer(401).fetchFn, NEW)).rejects.toThrow('GitHub did not accept this token')
    await expect(checkGithubTokenBlock(answer(404).fetchFn, NEW, { owner: 'octocat', repo: 'intro' })).rejects.toThrow('cannot read octocat/intro')
    const offline = async () => { throw new Error('offline') }
    await expect(checkGithubTokenBlock(offline, NEW)).rejects.toThrow('the token was not saved')
  })

  it('refuses an answer from anywhere but api.github.com', async () => {
    await expect(checkGithubTokenBlock(answer(200, 'https://elsewhere.example/user').fetchFn, NEW)).rejects.toThrow('unexpected')
  })
})

describe("this device's GitHub reader", () => {
  beforeEach(() => {
    vi.resetModules()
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
    Object.defineProperty(globalThis, 'window', { configurable: true, value: globalThis })
  })

  it('keeps the saved token when GitHub refuses the new one, and replaces it when GitHub accepts', async () => {
    const { STORAGE_KEYS } = await import('@/services/lego_blocks/units/storageKeyBlock')
    const { getGithubRepoSourceBlock } = await import('@/services/lego_blocks/integrations/githubRepoSourceBlock')
    localStorage.setItem(STORAGE_KEYS.githubSourceToken, OLD)
    const source = getGithubRepoSourceBlock()!

    vi.stubGlobal('fetch', answer(401).fetchFn)
    await expect(source.saveToken(NEW)).rejects.toThrow('GitHub did not accept this token')
    expect(localStorage.getItem(STORAGE_KEYS.githubSourceToken)).toBe(OLD)

    vi.stubGlobal('fetch', answer(200).fetchFn)
    await source.saveToken(NEW)
    expect(localStorage.getItem(STORAGE_KEYS.githubSourceToken)).toBe(NEW)
    vi.unstubAllGlobals()
  })
})
