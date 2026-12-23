import { beforeEach, describe, expect, it } from 'vitest'
import { createGithubRepoSourceBlock, githubCacheEvictionsBlock, parseGithubLinkedReposBlock, type GithubLinkedRepoBlock, type GithubSourceStoreBlock, type GithubTreeRowBlock } from '../electron/src/lego_blocks/githubRepoSourceCoreBlock'
import { untilBlock } from './helpers/untilBlock'

const sha = (n: number) => String(n).padStart(40, '0')
const b64 = (text: string) => Buffer.from(text).toString('base64').replace(/(.{60})/g, '$1\n')
const ID = 'github~octocat~intro'

function memoryStore() {
  const trees = new Map<string, GithubTreeRowBlock>()
  const blobs = new Map<string, Uint8Array>()
  const store: GithubSourceStoreBlock = {
    getTree: async id => trees.get(id) ?? null,
    putTree: async (row) => { trees.set(row.id, row) },
    deleteTree: async (id) => { trees.delete(id) },
    listTrees: async () => [...trees.values()],
    getBlob: async sha => blobs.get(sha) ?? null,
    putBlob: async (sha, bytes) => { blobs.set(sha, bytes) },
    deleteBlobs: async (shas) => { shas.forEach(sha => blobs.delete(sha)) },
    clear: async () => { trees.clear(); blobs.clear() },
  }
  return { store, trees, blobs }
}

/** A small GitHub: one repo, one branch, files by path. */
function fakeGithub() {
  const state = {
    files: new Map<string, string>([
      ['README.md', '# intro'],
      ['experiments/01/notes.md', 'what happened'],
      ['experiments/01/runs/r1/run.json', '{"ok":true}'],
      ['experiments/01/runs/r1/records.jsonl', 'x'.repeat(600 * 1024)],
      ['experiments/01/config.json', `{"key":"ghp_${'a'.repeat(36)}"}`],
      ['experiments/01/secrets.json', '{}'],
      ['experiments/01/weights.bin', 'bin'],
    ]),
    commit: 1,
    offline: false,
    status: 0,
    calls: [] as Array<{ url: string; headers: Record<string, string> }>,
  }
  const blobSha = new Map<string, string>()
  const shaOf = (path: string) => {
    const key = `${path}\n${state.files.get(path)}`
    if (!blobSha.has(key)) blobSha.set(key, sha(1000 + blobSha.size))
    return blobSha.get(key)!
  }
  const json = (body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status: 200, headers })
  const fetch = async (url: string, init: RequestInit) => {
    const headers = init.headers as Record<string, string>
    state.calls.push({ url, headers })
    if (state.offline) throw new TypeError('Load failed')
    if (state.status) return new Response('{}', { status: state.status })
    const path = url.replace('https://api.github.com', '').toLowerCase() // GitHub ignores case in names
    if (path === '/repos/octocat/intro') return json({ name: 'intro', owner: { login: 'octocat' }, default_branch: 'main' })
    if (path === '/repos/octocat/intro/branches/main') {
      const etag = `"e${state.commit}"`
      if (headers['If-None-Match'] === etag) return new Response(null, { status: 304 })
      return json({ commit: { sha: sha(state.commit), commit: { tree: { sha: sha(500 + state.commit) }, committer: { date: '2026-11-27T20:49:15Z' } } } }, { etag })
    }
    if (path.startsWith('/repos/octocat/intro/git/trees/')) {
      return json({ truncated: false, tree: [...state.files.keys()].map(file => ({ path: file, mode: '100644', type: 'blob', sha: shaOf(file), size: Buffer.byteLength(state.files.get(file)!) })) })
    }
    if (path.startsWith('/repos/octocat/intro/git/blobs/')) {
      const wanted = path.split('/').pop()
      const file = [...state.files.keys()].find(item => shaOf(item) === wanted)
      return file ? json({ encoding: 'base64', content: b64(state.files.get(file)!) }) : new Response('{}', { status: 404 })
    }
    return new Response('{}', { status: 404 })
  }
  return { state, fetch }
}

function setup(options: { token?: string | null } = {}) {
  const github = fakeGithub()
  const memory = memoryStore()
  let repos: GithubLinkedRepoBlock[] = []
  let now = 1_000_000
  let token = options.token === undefined ? 'github_pat_test' : options.token
  const shown: Array<() => void> = []
  const source = createGithubRepoSourceBlock({
    fetch: github.fetch,
    store: memory.store,
    token: () => token,
    decodeBase64: text => new Uint8Array(Buffer.from(text, 'base64')),
    repos: () => repos,
    saveRepos: (next) => { repos = next },
    now: () => now,
    whenShown: (callback) => { shown.push(callback); return () => { shown.splice(shown.indexOf(callback), 1) } },
  })
  return {
    source, github, memory, shown,
    wait: (ms: number) => { now += ms },
    setToken: (next: string | null) => { token = next },
    dropRepos: () => { repos = [] },
    callsTo: (part: string) => github.state.calls.filter(call => call.url.includes(part)).length,
  }
}

describe('githubRepoSourceBlock', () => {
  let t: ReturnType<typeof setup>
  beforeEach(async () => {
    t = setup()
    await t.source.addRepo('https://github.com/Octocat/Intro')
  })

  it('links a repo under the name GitHub gives it, on its default branch', () => {
    expect(t.source.list()).toEqual([{ id: ID, path: 'github.com/octocat/intro', kind: 'code', available: true }])
    expect(t.source.repos()[0].branch).toBe('main')
  })

  it('asks only api.github.com, with the token', () => {
    expect(t.github.state.calls.length).toBeGreaterThan(0)
    for (const call of t.github.state.calls) {
      expect(call.url.toLowerCase().startsWith('https://api.github.com/repos/octocat/intro')).toBe(true)
      expect(call.headers.Authorization).toBe('Bearer github_pat_test')
    }
  })

  it('lists a folder from one tree request and fetches a file only once', async () => {
    expect(await t.source.describe(ID, 'experiments/01/runs/r1')).toEqual({ type: 'folder', folders: [], files: [{ name: 'records.jsonl', size: 600 * 1024 }, { name: 'run.json', size: 11 }] })
    expect(await t.source.readText(ID, 'experiments/01/notes.md', 'text')).toBe('what happened')
    expect(await t.source.readText(ID, 'experiments/01/notes.md', 'text')).toBe('what happened')
    expect(t.callsTo('/git/trees/')).toBe(1)
    expect(t.callsTo('/git/blobs/')).toBe(1)
    expect(await t.source.stat(ID, 'experiments/01/notes.md')).toEqual({ mtime: Date.parse('2026-11-27T20:49:15Z'), ctime: Date.parse('2026-11-27T20:49:15Z'), size: 13 })
  })

  it('refuses what the desktop refuses, before fetching it', async () => {
    await expect(t.source.readText(ID, 'experiments/01/secrets.json', 'data')).rejects.toThrow('not available')
    await expect(t.source.readText(ID, 'experiments/01/weights.bin', 'text')).rejects.toThrow('not shown as text')
    await expect(t.source.readText(ID, 'experiments/01/runs/r1/records.jsonl', 'text')).rejects.toThrow('too large')
    await expect(t.source.readText(ID, '../intro2/README.md', 'text')).rejects.toThrow()
    await expect(t.source.readBytes(ID, 'README.md', 'image')).rejects.toThrow()
    await expect(t.source.readText(ID, 'experiments/01', 'text')).rejects.toThrow('not a file')
    expect(t.callsTo('/git/blobs/')).toBe(0)
    // The data route takes the large file the text route refused.
    expect((await t.source.readText(ID, 'experiments/01/runs/r1/records.jsonl', 'data')).length).toBe(600 * 1024)
    // A key inside an allowed file is caught after the fetch, and never returned.
    await expect(t.source.readText(ID, 'experiments/01/config.json', 'data')).rejects.toThrow('holds a key')
  })

  it('asks about the branch again only after a wait, and a branch that has not moved costs one small request', async () => {
    const before = t.callsTo('/branches/')
    await t.source.describe(ID, '')
    await t.source.readText(ID, 'README.md', 'text')
    expect(t.callsTo('/branches/')).toBe(before)
    t.wait(3 * 60 * 1000)
    await t.source.describe(ID, '')
    expect(t.callsTo('/branches/')).toBe(before + 1)
    expect(t.github.state.calls[t.github.state.calls.length - 1].headers['If-None-Match']).toBe('"e1"')
    expect(t.callsTo('/git/trees/')).toBe(1)
  })

  it('picks up a new commit when the app comes back to the front, and tells the page', async () => {
    let changed = 0
    const stop = t.source.watch(ID, () => { changed += 1 })
    expect(t.shown).toHaveLength(1)
    t.github.state.files.set('experiments/02/README.md', 'new run')
    t.github.state.commit = 2
    t.shown[0]()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(changed).toBe(0) // checked moments ago: not asked again yet
    t.wait(3 * 60 * 1000)
    t.shown[0]()
    await untilBlock(() => expect(changed).toBe(1))
    expect(await t.source.readText(ID, 'experiments/02/README.md', 'text')).toBe('new run')
    stop()
    expect(t.shown).toHaveLength(0)
  })

  it('still opens what it holds with no connection, and says so plainly for what it does not', async () => {
    await t.source.readText(ID, 'README.md', 'text')
    t.github.state.offline = true
    t.wait(10 * 60 * 1000)
    expect(await t.source.readText(ID, 'README.md', 'text')).toBe('# intro')
    expect((await t.source.status(ID)).problem).toMatch(/could not be reached/)
    await expect(t.source.readText(ID, 'experiments/01/notes.md', 'text')).rejects.toThrow('has not been opened on this device before')
    // A repo opened in an earlier session reads from the device too.
    const later = setup()
    later.github.state.offline = true
    await expect(later.source.describe(ID, '')).rejects.toThrow('no longer set up')
  })

  it('says what is wrong in plain words', async () => {
    const none = setup({ token: null })
    await expect(none.source.addRepo('octocat/intro')).rejects.toThrow('Add a GitHub token')
    await expect(t.source.addRepo('octocat/intro')).rejects.toThrow('already linked')
    await expect(t.source.addRepo('not a repo')).rejects.toThrow('owner/name')
    const refused = setup()
    refused.github.state.status = 401
    await expect(refused.source.addRepo('octocat/intro')).rejects.toThrow('did not accept the token')
    expect(refused.source.list()).toEqual([])
  })

  it('removing a repo deletes what was downloaded from it', async () => {
    await t.source.readText(ID, 'README.md', 'text')
    expect(t.memory.blobs.size).toBe(1)
    await t.source.removeRepo(ID)
    expect(t.source.list()).toEqual([])
    expect(t.memory.trees.size).toBe(0)
    expect(t.memory.blobs.size).toBe(0)
    await expect(t.source.describe(ID, '')).rejects.toThrow('no longer set up')
  })

  it('drops a saved repo list it cannot trust', () => {
    expect(parseGithubLinkedReposBlock([{ owner: 'a', repo: 'b', branch: 'main' }, { owner: 'a/b', repo: 'c', branch: 'main' }, { owner: 'a', repo: 'b', branch: '../x' }, 'x', null])).toEqual([{ owner: 'a', repo: 'b', branch: 'main' }])
    expect(parseGithubLinkedReposBlock('nope')).toEqual([])
  })

  it('evicts the files opened longest ago once the cache is over its size', () => {
    const meta = [{ sha: 'old', size: 60, usedAt: 1 }, { sha: 'mid', size: 30, usedAt: 2 }, { sha: 'new', size: 30, usedAt: 3 }]
    expect(githubCacheEvictionsBlock(meta, 200)).toEqual([])
    expect(githubCacheEvictionsBlock(meta, 100)).toEqual(['old'])
  })
  it('forgets downloads from a repo that left the list on another device', async () => {
    await t.source.readText(ID, 'README.md', 'text')
    t.dropRepos()
    await t.source.forgetUnlisted()
    expect(t.memory.trees.size).toBe(0)
    expect(t.memory.blobs.size).toBe(0)
  })

  it('keeps the mark on a repo the desktop found, and nothing else from a saved row', () => {
    expect(parseGithubLinkedReposBlock([{ owner: 'a', repo: 'b', branch: 'main', auto: true, url: 'https://evil.example' }, { owner: 'c', repo: 'd', branch: 'dev', auto: 'yes' }]))
      .toEqual([{ owner: 'a', repo: 'b', branch: 'main', auto: true }, { owner: 'c', repo: 'd', branch: 'dev' }])
  })
})
