import { createHash } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { createGithubThreadsBlock, type GithubThreadsCopyBlock } from '../electron/src/lego_blocks/githubThreadsBlock'

// The rule under test (docs/contracts/SECURITY.md): the saved GitHub token
// writes only issues, only in the `threads` repository of its own account.

const DONE = { hasNextPage: false, endCursor: null }
const listed = (login = 'ada', repository: unknown = { isPrivate: true, issues: { pageInfo: DONE, nodes: [] } }) =>
  ({ data: { viewer: { login, repository } } })

/** The copy kept on this computer, in memory. */
function copyStore(kept: GithubThreadsCopyBlock | null = null) {
  const store = { kept, hash: (text: string) => createHash('sha256').update(text).digest('hex'), read: async () => store.kept, write: async (copy: GithubThreadsCopyBlock) => { store.kept = copy }, drop: async () => { store.kept = null } }
  return store
}

function setUp(answers: Array<{ status?: number; body?: unknown; headers?: Record<string, string> }> = [], token: string | null = 'github_pat_secret', copy = copyStore()) {
  const queue = [...answers]
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => {
    const { status = 200, body = listed(), headers } = queue.shift() ?? {}
    return new Response(body === null ? null : JSON.stringify(body), { status, headers })
  })
  return { fetch, copy, threads: createGithubThreadsBlock({ fetch, token: async () => token, copy }) }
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

  it('reads one Markdown document attached to a topic, only in that repository and only while it is private', async () => {
    const plain = { type: 'generic', body: '<script>x</script> words' }
    const { fetch, threads } = setUp([{}, { body: { artifact: plain, versions: [] } }, {}, { body: { ...plain, type: 'plan' } }])
    expect(await threads.brief(7, 2)).toEqual({ ok: true, value: plain.body })
    expect(await threads.brief(7, 3)).toEqual({ ok: true, value: plain.body })
    expect(asked(fetch).filter(line => !line.endsWith('/graphql'))).toEqual([2, 3].map(number => `GET https://api.github.com/repos/ada/threads/issues/7/artifacts/${number}?per_page=1`))
    for (const [, init] of fetch.mock.calls) expect(init.redirect).toBe('error')

    const open = setUp([{}, { body: plain }, { body: listed('ada', { isPrivate: false, issues: { pageInfo: DONE, nodes: [] } }) }])
    await open.threads.brief(7, 2)
    expect(await open.threads.brief(7, 2)).toMatchObject({ ok: false, problem: 'public' })
    expect(open.fetch).toHaveBeenCalledTimes(3)
  })

  it('reads nothing else that can be attached, nothing too long, and nothing by anything but numbers', async () => {
    for (const body of [{ type: 'embedded_html', body: '<p>x</p>' }, { type: 'link', body: 'https://evil.example' }, { type: 'generic', body: 'x'.repeat(200_001) }, { type: 'generic', body: { a: 1 } }, { body: 'x' }, null]) {
      expect(await setUp([{}, { body }]).threads.brief(7, 2), JSON.stringify(body)?.slice(0, 60)).toMatchObject({ ok: false, problem: 'failed' })
    }
    for (const status of [403, 404, 410]) expect(await setUp([{}, { status, body: {} }]).threads.brief(7, 2)).toMatchObject({ ok: false, problem: 'failed', message: expect.stringContaining('brief') })
    const { fetch, threads } = setUp()
    for (const bad of ['2', '../../../other', 0, -1, 1.5, NaN, null, undefined]) {
      expect((await threads.brief(bad, 2)).ok).toBe(false)
      expect((await threads.brief(7, bad)).ok).toBe(false)
    }
    expect(fetch).not.toHaveBeenCalled()
  })

  it('uses the repository chosen in Settings, drops what it read elsewhere when that changes, and still refuses a public one', async () => {
    let repo = { owner: 'team', name: 'talks' }
    let isPrivate = true
    const node = { number: 1, title: 't', body: 'b', state: 'OPEN', createdAt: '2026-12-17T00:00:00Z', updatedAt: '2026-12-17T00:00:00Z', parent: null, labels: { nodes: [] }, comments: { totalCount: 0, nodes: [] } }
    const fetch = vi.fn(async (url: string, _init: RequestInit) => new Response(JSON.stringify(url.endsWith('/graphql')
      ? { data: { viewer: { login: 'ada' }, repository: { isPrivate, issues: { pageInfo: DONE, nodes: [node] }, places: { totalCount: 1, nodes: [node] } } } }
      : {})))
    const copy = copyStore()
    const threads = createGithubThreadsBlock({ fetch, token: async () => 'github_pat_secret', copy, repo: () => repo })
    expect((await threads.look(0, false)).ok).toBe(true)
    expect(String(fetch.mock.calls[0][1].body)).toContain('repository(owner: \\"team\\", name: \\"talks\\"')
    await threads.comment(1, 'hello')
    expect(asked(fetch).slice(-1)[0]).toBe('POST https://api.github.com/repos/team/talks/issues/1/comments')
    repo = { owner: 'team', name: 'other' }
    expect(await threads.known()).toEqual({ ok: true, value: null })
    expect(copy.kept).toBeNull()
    await threads.comment(1, 'hello')
    expect(asked(fetch).slice(-1)[0]).toBe('POST https://api.github.com/repos/team/other/issues/1/comments')
    isPrivate = false
    expect(await threads.look(0, true)).toMatchObject({ ok: false, problem: 'public' })
  })

  it('refuses an account name that could change the address', async () => {
    const { fetch, threads } = setUp([{ body: listed('ada/other/x?') }])
    expect((await threads.comment(1, 'hello')).ok).toBe(false)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('says what is wrong with the token, and never shows it', async () => {
    expect(await setUp([], null).threads.look(0, true)).toMatchObject({ ok: false, problem: 'no-token' })
    expect(await setUp([{ status: 401, body: {} }]).threads.look(0, true)).toMatchObject({ ok: false, problem: 'no-access' })
    expect(await setUp([{ body: listed('ada', null) }]).threads.look(0, true)).toMatchObject({ ok: false, problem: 'no-access' })
    expect(await setUp([{}, { status: 403, body: {} }]).threads.comment(1, 'hello')).toMatchObject({ ok: false, problem: 'read-only' })
    const broken = createGithubThreadsBlock({ copy: copyStore(), token: async () => 'github_pat_secret', fetch: async () => { throw new Error('failed with github_pat_secret') } })
    expect(JSON.stringify(await broken.look(0, true))).not.toContain('github_pat_secret')
  })

  it('reads every page', async () => {
    const node = (number: number) => ({ number, title: 't', body: 'b', state: 'OPEN', createdAt: '2026-12-17T00:00:00Z', updatedAt: '2026-12-17T00:00:00Z', parent: null, labels: { nodes: [{ name: 'channel' }] }, comments: { totalCount: 0, nodes: [] } })
    const page = (number: number, hasNextPage: boolean) => ({ body: listed('ada', { isPrivate: true, issues: { pageInfo: { hasNextPage, endCursor: 'next' }, nodes: [node(number)] } }) })
    const answer = await setUp([page(1, true), page(2, false)]).threads.look(0, true)
    expect(answer.ok && answer.value.issues?.map(issue => issue.number)).toEqual([1, 2])
  })

  it('neither reads nor posts when the repository is public', async () => {
    const open = { isPrivate: false, issues: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } }
    const { fetch, threads } = setUp([{ body: listed('ada', open) }, { body: listed('ada', open) }])
    expect(await threads.look(0, true)).toMatchObject({ ok: false, problem: 'public' })
    expect(await threads.comment(1, 'hello')).toMatchObject({ ok: false, problem: 'public' })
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
    expect(await setUp([{ status: 403, body: {}, headers: { 'x-ratelimit-remaining': '0' } }]).threads.look(0, true)).toMatchObject({ ok: false, problem: 'failed' })
    expect(await setUp([{ body: { data: null, errors: [{ type: 'RATE_LIMITED' }] } }]).threads.look(0, true)).toMatchObject({ ok: false, problem: 'failed' })
  })

  it('closes a topic it could not put inside another, instead of leaving it loose', async () => {
    const { fetch, threads } = setUp([{}, { body: { id: 91, number: 9 } }, { status: 500, body: {} }, {}])
    expect((await threads.open(7, 'A question?', 'Some words')).ok).toBe(false)
    expect(asked(fetch).slice(-1)[0]).toBe('PATCH https://api.github.com/repos/ada/threads/issues/9')
  })
})

describe('reading only what is new', () => {
  const node = (number: number, updatedAt: string, over: Record<string, unknown> = {}) => ({
    number, title: `Topic ${number}`, body: 'b', state: 'OPEN', createdAt: '2026-12-17T00:00:00Z', updatedAt, parent: null,
    labels: { nodes: [] }, comments: { totalCount: 0, nodes: [] }, ...over,
  })
  type Node = ReturnType<typeof node>
  const said = (id: string, body: string) => ({ totalCount: 1, nodes: [{ id, body, createdAt: '2026-12-17T02:00:00Z' }] })
  const all = (...nodes: Node[]) => ({ body: listed('ada', { isPrivate: true, issues: { pageInfo: DONE, nodes } }) })
  const news = (changed: Node[], places: Node[]) => ({ body: listed('ada', {
    isPrivate: true, issues: { pageInfo: DONE, nodes: changed },
    places: { totalCount: places.length, nodes: places.map(({ number, state, parent, labels }) => ({ number, state, parent, labels })) },
  }) })
  const ONE = node(1, '2026-12-17T01:00:00Z')
  const TWO = node(2, '2026-12-17T01:30:00Z')
  const value = <T>(answer: { ok: true; value: T } | { ok: false }): T => {
    if (!answer.ok) throw new Error('it failed')
    return answer.value
  }

  it('asks since the newest time GitHub itself gave, and says so when nothing changed', async () => {
    const { fetch, threads } = setUp([all(ONE, TWO), news([TWO], [ONE, TWO])])
    const first = value(await threads.look(0, false))
    expect(first.issues).toHaveLength(2)
    expect(value(await threads.look(first.revision, false))).toEqual({ revision: first.revision, issues: null })
    expect(JSON.parse(String(fetch.mock.calls[1][1].body)).variables).toEqual({ since: '2026-12-17T01:30:00Z' })
  })

  it('notices a new post, a move, a label and an issue that is gone', async () => {
    const { threads } = setUp([
      all(ONE, TWO, node(3, '2026-12-17T01:00:00Z')),
      news([{ ...TWO, updatedAt: '2026-12-17T02:00:00Z', comments: said('c1', 'hello') as never }], [ONE, TWO, node(3, '')]),
      // Moving and labelling leave GitHub's updatedAt as it was.
      news([], [ONE, node(2, '', { parent: { number: 1 }, labels: { nodes: [{ name: 'waiting' }] } }), node(3, '')]),
      news([], [ONE, node(2, '', { parent: { number: 1 }, labels: { nodes: [{ name: 'waiting' }] } })]),
    ])
    await threads.look(0, false)
    expect(value(await threads.look(0, false)).issues?.[1].comments).toEqual([{ id: 'c1', body: 'hello', createdAt: '2026-12-17T02:00:00Z' }])
    expect(value(await threads.look(0, false)).issues?.[1]).toMatchObject({ parent: 1, labels: ['waiting'], commentCount: 1 })
    expect(value(await threads.look(0, false)).issues?.map(issue => issue.number)).toEqual([1, 2])
  })

  it('has a post as soon as GitHub took it, and a look asked for before it does not take it away', async () => {
    let letGo: () => void = () => undefined
    const held = new Promise<void>((resolve) => { letGo = resolve })
    const answers = [all(ONE), news([], [ONE]), { body: { node_id: 'c9', body: 'mine', created_at: '2026-12-17T03:00:00Z' } }, news([{ ...ONE, updatedAt: '2026-12-17T03:00:00Z', comments: { ...said('c9', 'mine'), nodes: [{ id: 'c9', body: 'mine', createdAt: '2026-12-17T03:00:00Z' }] } as never }], [ONE])]
    let asks = 0
    const threads = createGithubThreadsBlock({ copy: copyStore(), token: async () => 'github_pat_secret', fetch: async () => {
      const mine = asks++
      const answer = answers[mine]
      if (mine === 1) await held
      return new Response(JSON.stringify(answer.body), { status: 200 })
    } })
    await threads.look(0, false)
    const slow = threads.look(0, false)
    await vi.waitFor(() => expect(asks).toBe(2))
    expect((await threads.comment(1, 'mine')).ok).toBe(true)
    expect(value(await threads.known())?.issues?.[0].comments.map(comment => comment.body)).toEqual(['mine'])
    letGo()
    expect(value(await slow).issues?.[0].comments.map(comment => comment.body)).toEqual(['mine'])
  })

  it('shows the kept copy without asking GitHub, only to the token it was read with', async () => {
    const { copy, threads } = setUp([all(ONE)])
    await threads.look(0, false)
    expect(JSON.stringify(copy.kept)).not.toContain('github_pat_secret')

    const again = setUp([], 'github_pat_secret', copyStore(copy.kept))
    expect(value(await again.threads.known())?.issues).toHaveLength(1)
    expect(again.fetch).not.toHaveBeenCalled()

    const other = setUp([], 'github_pat_other', copyStore(copy.kept))
    expect(value(await other.threads.known())).toBeNull()
    expect(other.copy.kept).toBeNull()
  })

  it('starts as if there were no copy when it cannot be read', async () => {
    const { threads } = setUp([all(ONE)], 'github_pat_secret', { ...copyStore(), read: async () => { throw new Error('damaged') } })
    expect(value(await threads.known())).toBeNull()
    expect(value(await threads.look(0, false)).issues).toHaveLength(1)
  })

  it('keeps nothing once the repository is public, out of reach, or the token is gone', async () => {
    const open = { body: listed('ada', { isPrivate: false, issues: { pageInfo: DONE, nodes: [ONE] }, places: { totalCount: 0, nodes: [] } }) }
    for (const [answer, problem] of [[open, 'public'], [{ body: listed('ada', null) }, 'no-access'], [{ status: 401, body: {} }, 'no-access']] as const) {
      const { copy, threads } = setUp([all(ONE), answer])
      await threads.look(0, false)
      expect(copy.kept).not.toBeNull()
      expect(await threads.look(0, false)).toMatchObject({ ok: false, problem })
      expect(copy.kept).toBeNull()
      expect(value(await threads.known())).toBeNull()
    }
    const { copy, threads } = setUp([all(ONE)])
    await threads.look(0, false)
    await threads.forget()
    expect(copy.kept).toBeNull()
    // A failing network takes nothing away.
    const offline = setUp([all(ONE), { status: 500, body: {} }])
    await offline.threads.look(0, false)
    expect((await offline.threads.look(0, false)).ok).toBe(false)
    expect(value(await offline.threads.known())?.issues).toHaveLength(1)
  })

  it('does not bring the copy back when the token is removed while GitHub answers', async () => {
    let saved: string | null = 'github_pat_secret'
    let letGo: () => void = () => undefined
    const held = new Promise<void>((resolve) => { letGo = resolve })
    const copy = copyStore()
    const fetch = vi.fn(async () => { await held; return new Response(JSON.stringify(all(ONE).body), { status: 200 }) })
    const threads = createGithubThreadsBlock({ copy, fetch, token: async () => saved })
    const slow = threads.look(0, true)
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled())
    saved = null
    await threads.forget()
    letGo()
    expect((await slow).ok).toBe(false)
    expect(copy.kept).toBeNull()
  })
})
