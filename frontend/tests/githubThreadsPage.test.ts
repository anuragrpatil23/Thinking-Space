import { beforeEach, describe, expect, it, vi } from 'vitest'

// The rule under test (docs/contracts/SECURITY.md): on the iPhone and iPad the
// page asks what main asks on the Mac, by the same code, and less of it.

const { request, token, isNative } = vi.hoisted(() => ({ request: vi.fn(), token: vi.fn(), isNative: vi.fn() }))
vi.mock('@capacitor/core', () => ({ CapacitorHttp: { request } }))
vi.mock('@/services/lego_blocks/integrations/githubTokenStoreBlock', () => ({ readPageGithubTokenBlock: token }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({ isCapacitorNative: isNative }))

import { githubThreadsPageBlock as threads } from '@/services/lego_blocks/integrations/githubThreadsPageBlock'

const whose = (isPrivate = true) => ({ status: 200, headers: {}, data: { data: { viewer: { login: 'ada', repository: { isPrivate, issues: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } } } } } })

beforeEach(() => { isNative.mockReturnValue(true); request.mockReset(); token.mockReset().mockResolvedValue('github_pat_made_up') })

describe('threads on the phone', () => {
  it('offers reading, opening, posting and taking a label off, and nothing else', () => {
    expect(Object.keys(threads).sort()).toEqual(['comment', 'known', 'look', 'open', 'removeLabel'])
  })

  it('asks nothing in a browser, whatever the page there says', async () => {
    isNative.mockReturnValue(false)
    expect(await threads.look(0, true)).toMatchObject({ ok: false })
    expect(await threads.comment(7, 'hello')).toMatchObject({ ok: false })
    expect(request).not.toHaveBeenCalled()
  })

  it('asks nothing without a token', async () => {
    token.mockResolvedValue(null)
    expect(await threads.look(0, true)).toMatchObject({ ok: false, problem: 'no-token' })
    expect(request).not.toHaveBeenCalled()
  })

  it('posts only in the account\'s own threads repository, and never follows a redirect', async () => {
    request.mockResolvedValueOnce(whose()).mockResolvedValue({ status: 201, headers: {}, data: { node_id: 'c', body: 'hello', created_at: '2026-12-23T00:00:00Z' } })
    expect(await threads.comment(7, 'hello')).toMatchObject({ ok: true })
    expect(request.mock.calls.map(([asked]) => `${asked.method} ${asked.url}`)).toEqual(['POST https://api.github.com/graphql', 'POST https://api.github.com/repos/ada/threads/issues/7/comments'])
    for (const [asked] of request.mock.calls) expect(asked.disableRedirects).toBe(true)
    expect(request.mock.calls[1][0].data).toEqual({ body: 'hello' })
    request.mockResolvedValue({ status: 301, headers: { location: 'https://example.com' }, data: '' })
    expect(await threads.comment(7, 'hello')).toMatchObject({ ok: false })
  })

  it('takes an answer without a body, and says when there is no network', async () => {
    request.mockResolvedValueOnce(whose()).mockResolvedValueOnce({ status: 204, headers: {}, data: '' }).mockRejectedValueOnce(new Error('offline'))
    token.mockResolvedValue('github_pat_another')
    expect(await threads.removeLabel(7, 'waiting for Ada')).toMatchObject({ ok: true })
    expect(await threads.comment(7, 'hello')).toEqual({ ok: false, problem: 'failed', message: 'Could not reach GitHub.' })
  })

  it('reads and posts nothing in a public repository', async () => {
    token.mockResolvedValue('github_pat_third')
    request.mockResolvedValue(whose(false))
    expect(await threads.look(0, true)).toMatchObject({ ok: false, problem: 'public' })
    expect(await threads.open(3, 'An idea', 'words')).toMatchObject({ ok: false, problem: 'public' })
    expect(request.mock.calls.every(([asked]) => asked.url.endsWith('/graphql'))).toBe(true)
  })
})
