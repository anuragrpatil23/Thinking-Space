import { describe, expect, it, vi } from 'vitest'
import { createGithubThreadsBlock } from '../electron/src/lego_blocks/githubThreadsBlock'

// The rule under test (docs/contracts/SECURITY.md): the saved GitHub token
// writes only issues, only in the `threads` repository of its own account.

const listed = (login = 'ada', repository: unknown = { isPrivate: true, issues: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } }) =>
  ({ data: { viewer: { login, repository } } })

function setUp(answers: Array<{ status?: number; body?: unknown; headers?: Record<string, string> }> = [], token: string | null = 'github_pat_secret') {
  const queue = [...answers]
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => {
    const { status = 200, body = listed(), headers } = queue.shift() ?? {}
    return new Response(body === null ? null : JSON.stringify(body), { status, headers })
  })
  return { fetch, threads: createGithubThreadsBlock({ fetch, token: async () => token }) }
}
const asked = (fetch: ReturnType<typeof setUp>['fetch']) => fetch.mock.calls.map(([url, init]) => `${init.method} ${url}`)

describe('GitHub threads', () => {
  it('writes only to the threads repository of the token\'s own account', async () => {
    const { fetch, threads } = setUp([{}, { body: { id: 91, number: 9 } }, {}])
    expect(await threads.open(7, 'A question?', 'Some words')).toEqual({ ok: true, value: 9 })
    await threads.comment(9, 'hello')
    await threads.removeLabel(9, 'waiting for x/../../y')
    await threads.close(9)
    const home = 'https://api.github.com/repos/ada/threads/issues'
    expect(asked(fetch)).toEqual([
      'POST https://api.github.com/graphql',
      `POST ${home}`,
      `POST ${home}/7/sub_issues`,
      `POST ${home}/9/comments`,
      `DELETE ${home}/9/labels/waiting%20for%20x%2F..%2F..%2Fy`,
      `PATCH ${home}/9`,
    ])
    for (const [, init] of fetch.mock.calls) expect(init.redirect).toBe('error')
  })

  it('refuses anything but a plain number for a topic, before asking GitHub', async () => {
    const { fetch, threads } = setUp()
    for (const bad of ['7', '../../other/issues/1', 0, -1, 1.5, NaN, null, { toString: () => '7' }]) {
      expect((await threads.comment(bad, 'hello')).ok, String(bad)).toBe(false)
      expect((await threads.close(bad)).ok).toBe(false)
      expect((await threads.open(bad, 'title', 'body')).ok).toBe(false)
    }
    expect((await threads.comment(1, '  ')).ok).toBe(false)
    expect((await threads.comment(1, 'x'.repeat(60_001))).ok).toBe(false)
    // Only the question of whose repository it is may have been asked; nothing was written.
    expect(asked(fetch).filter(line => !line.endsWith('/graphql'))).toEqual([])
  })

  it('refuses an account name that could change the address', async () => {
    const { fetch, threads } = setUp([{ body: listed('ada/other/x?') }])
    expect((await threads.comment(1, 'hello')).ok).toBe(false)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('says what is wrong with the token, and never shows it', async () => {
    expect(await setUp([], null).threads.list()).toMatchObject({ ok: false, problem: 'no-token' })
    expect(await setUp([{ status: 401, body: {} }]).threads.list()).toMatchObject({ ok: false, problem: 'no-access' })
    expect(await setUp([{ body: listed('ada', null) }]).threads.list()).toMatchObject({ ok: false, problem: 'no-access' })
    expect(await setUp([{}, { status: 403, body: {} }]).threads.comment(1, 'hello')).toMatchObject({ ok: false, problem: 'read-only' })
    const broken = createGithubThreadsBlock({ token: async () => 'github_pat_secret', fetch: async () => { throw new Error('failed with github_pat_secret') } })
    expect(JSON.stringify(await broken.list())).not.toContain('github_pat_secret')
  })

  it('reads every page', async () => {
    const node = (number: number) => ({ number, title: 't', body: 'b', state: 'OPEN', createdAt: '2026-12-17T00:00:00Z', parent: null, labels: { nodes: [{ name: 'channel' }] }, comments: { totalCount: 0, nodes: [] } })
    const page = (number: number, hasNextPage: boolean) => ({ body: listed('ada', { isPrivate: true, issues: { pageInfo: { hasNextPage, endCursor: 'next' }, nodes: [node(number)] } }) })
    const answer = await setUp([page(1, true), page(2, false)]).threads.list()
    expect(answer.ok && answer.value.map(issue => issue.number)).toEqual([1, 2])
  })

  it('neither reads nor posts when the repository is public', async () => {
    const open = { isPrivate: false, issues: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } }
    const { fetch, threads } = setUp([{ body: listed('ada', open) }, { body: listed('ada', open) }])
    expect(await threads.list()).toMatchObject({ ok: false, problem: 'failed' })
    expect((await threads.comment(1, 'hello')).ok).toBe(false)
    expect(asked(fetch).filter(line => !line.endsWith('/graphql'))).toEqual([])
  })

  it('moves a topic by two numbers, looking its id up itself', async () => {
    const { fetch, threads } = setUp([{}, { body: { id: 91, number: 9 } }, {}])
    expect(await threads.move(9, 7)).toMatchObject({ ok: true })
    const home = 'https://api.github.com/repos/ada/threads/issues'
    expect(asked(fetch)).toEqual(['POST https://api.github.com/graphql', `GET ${home}/9`, `POST ${home}/7/sub_issues`])
    expect(JSON.parse(String(fetch.mock.calls[2][1].body))).toEqual({ sub_issue_id: 91, replace_parent: true })
  })

  it('does not move a topic into itself, or by anything but numbers', async () => {
    const { fetch, threads } = setUp()
    for (const [from, to] of [[9, 9], ['9', 7], [9, '../../other/issues/1'], [0, 7], [9, null]]) {
      expect((await threads.move(from, to)).ok, `${from} to ${to}`).toBe(false)
    }
    expect(fetch).not.toHaveBeenCalled()
  })

  it('says a refused move and a topic that is gone for what they are, not as a fault of the token', async () => {
    expect(await setUp([{}, { body: { id: 91 } }, { status: 422, body: {} }]).threads.move(9, 7)).toMatchObject({ ok: false, problem: 'failed' })
    expect(await setUp([{}, { status: 404, body: {} }]).threads.move(9, 7)).toMatchObject({ ok: false, problem: 'failed' })
  })

  it('refuses a label that would climb to another address', async () => {
    const { fetch, threads } = setUp()
    expect((await threads.removeLabel(9, '.')).ok).toBe(false)
    expect((await threads.removeLabel(9, '..')).ok).toBe(false)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('counts a label that is already off as taken off', async () => {
    expect(await setUp([{}, { status: 404, body: {} }]).threads.removeLabel(9, 'waiting')).toMatchObject({ ok: true })
  })

  it('does not blame the token for a busy or failing GitHub', async () => {
    expect(await setUp([{}, { status: 403, body: {}, headers: { 'retry-after': '60' } }]).threads.comment(1, 'hello')).toMatchObject({ ok: false, problem: 'failed' })
    expect(await setUp([{ status: 403, body: {}, headers: { 'x-ratelimit-remaining': '0' } }]).threads.list()).toMatchObject({ ok: false, problem: 'failed' })
    expect(await setUp([{ body: { data: null, errors: [{ type: 'RATE_LIMITED' }] } }]).threads.list()).toMatchObject({ ok: false, problem: 'failed' })
  })

  it('closes a topic it could not put inside another, instead of leaving it loose', async () => {
    const { fetch, threads } = setUp([{}, { body: { id: 91, number: 9 } }, { status: 500, body: {} }, {}])
    expect((await threads.open(7, 'A question?', 'Some words')).ok).toBe(false)
    expect(asked(fetch).slice(-1)[0]).toBe('PATCH https://api.github.com/repos/ada/threads/issues/9')
  })
})
