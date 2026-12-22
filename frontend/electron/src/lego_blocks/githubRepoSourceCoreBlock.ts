import {
  describeGithubTreePathBlock,
  githubFolderIdBlock,
  githubFolderPathBlock,
  githubTreeFilesBlock,
  githubTreeIndexBlock,
  parseGithubRepoBlock,
  type GithubTreeFileBlock,
  type GithubTreeIndexBlock,
} from './githubRepoTreeBlock'
import { assertLinkedCodeReadableBlock, linkedCodeCheckedTextBlock, type LinkedCodeReadKindBlock } from './linkedCodeRulesBlock'

// A GitHub repo read as a linked code folder, for when the folder on disk
// cannot be reached: always on the iPad, and on the desktop when its drive is
// not mounted or the repo was never cloned. Pure: both the main process (the
// desktop's reader) and the renderer (the iPad's) compile this file, and each
// hands it its own fetch, store and token. Read only, and only ever from
// api.github.com, at addresses built here from a checked owner, repo, branch
// and sha. No caller passes a URL. The same rules as the desktop decide what
// may be shown (linkedCodeRulesBlock), and they are applied to GitHub's file
// list before a file is fetched. See docs/contracts/SECURITY.md.
//
// One request lists the whole repo. After that a file is fetched once and kept
// under its git sha, so a page that opens again reads from the device, and a
// repo that has been opened before still opens with no connection.

export interface GithubTreeRowBlock {
  /** The linked folder id, `github~owner~repo`. */
  id: string
  branch: string
  commitSha: string
  /** When the branch's newest commit was made, in milliseconds. */
  committedAt: number
  /** GitHub's ETag for the branch, sent back so an unchanged branch costs nothing to check. */
  etag: string | null
  files: GithubTreeFileBlock[]
}

/** Where downloads are kept: IndexedDB on the iPad, a folder in the app's data on the desktop. A cache and nothing else. */
export interface GithubSourceStoreBlock {
  getTree(id: string): Promise<GithubTreeRowBlock | null>
  putTree(row: GithubTreeRowBlock): Promise<void>
  deleteTree(id: string): Promise<void>
  listTrees(): Promise<GithubTreeRowBlock[]>
  getBlob(sha: string): Promise<Uint8Array | null>
  putBlob(sha: string, bytes: Uint8Array): Promise<void>
  deleteBlobs(shas: string[]): Promise<void>
  clear(): Promise<void>
}

// Past this, the files opened longest ago are dropped until the cache is back under four fifths of it.
export const GITHUB_CACHE_MAX_BYTES_BLOCK = 400 * 1024 * 1024

/** The blob shas to drop, oldest use first, so the total fits again. Empty when it already fits. */
export function githubCacheEvictionsBlock(meta: Array<{ sha: string; size: number; usedAt: number }>, maxBytes = GITHUB_CACHE_MAX_BYTES_BLOCK): string[] {
  let total = meta.reduce((sum, row) => sum + row.size, 0)
  if (total <= maxBytes) return []
  const drop: string[] = []
  for (const row of [...meta].sort((a, b) => a.usedAt - b.usedAt)) {
    if (total <= maxBytes * 0.8) break
    drop.push(row.sha)
    total -= row.size
  }
  return drop
}

export interface GithubLinkedRepoBlock {
  owner: string
  repo: string
  branch: string
  /** True when the desktop found this repo from a linked folder's git remote, so nobody typed it. */
  auto?: boolean
}

export interface GithubLinkedFolderRowBlock {
  id: string
  path: string
  kind: 'code'
  available: boolean
}

export interface GithubRepoStatusBlock {
  /** The commit the device holds, or null before the first read. */
  commitSha: string | null
  committedAt: number | null
  /** Why the last check with GitHub failed, when it did. The held copy is still shown. */
  problem: string | null
}

export interface GithubSourceDepsBlock {
  fetch: (url: string, init: RequestInit) => Promise<Response>
  store: GithubSourceStoreBlock
  token(): string | null | Promise<string | null>
  decodeBase64(text: string): Uint8Array
  repos(): GithubLinkedRepoBlock[]
  saveRepos(repos: GithubLinkedRepoBlock[]): void
  now(): number
  /** Calls back each time the app comes to the front. Returns the stop function. */
  whenShown(callback: () => void): () => void
}

interface LoadedRepo {
  row: GithubTreeRowBlock
  index: GithubTreeIndexBlock
  checkedAt: number
  problem: string | null
}

const API_ORIGIN = 'https://api.github.com'
// A branch is asked about again only after this long, however many files a page reads.
const RECHECK_AFTER_MS = 2 * 60 * 1000
const MAX_REQUESTS_AT_ONCE = 6
const BRANCH = /^(?!\/)(?!.*\/\/)(?!.*\.\.)[\w./-]{1,200}$/
const SHA = /^[0-9a-f]{40}$/

const sameRepo = (a: { owner: string; repo: string }, b: { owner: string; repo: string }) =>
  a.owner.toLowerCase() === b.owner.toLowerCase() && a.repo.toLowerCase() === b.repo.toLowerCase()

/** The saved repo list, with anything malformed dropped. */
export function parseGithubLinkedReposBlock(raw: unknown): GithubLinkedRepoBlock[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((item): GithubLinkedRepoBlock[] => {
    const row = item as Partial<GithubLinkedRepoBlock> | null
    if (!row || typeof row.owner !== 'string' || typeof row.repo !== 'string' || typeof row.branch !== 'string') return []
    const repo = parseGithubRepoBlock(`${row.owner}/${row.repo}`)
    return repo && BRANCH.test(row.branch) ? [{ ...repo, branch: row.branch, ...(row.auto === true ? { auto: true } : {}) }] : []
  })
}

/**
 * Asks GitHub whether a new token works before it is kept, so a refused one never
 * replaces the saved one. One GET with it: to the first linked repo when there is
 * one (the token must read it), else to /user. Only api.github.com; the token is
 * not stored here. Throws, in plain words, when it would not work.
 */
export async function checkGithubTokenBlock(
  fetchFn: (url: string, init: RequestInit) => Promise<Response>,
  token: string,
  repo?: { owner: string; repo: string } | null,
): Promise<void> {
  const named = repo ? parseGithubRepoBlock(`${repo.owner}/${repo.repo}`) : null
  const path = named ? `/repos/${encodeURIComponent(named.owner)}/${encodeURIComponent(named.repo)}` : '/user'
  let response: Response
  try {
    response = await fetchFn(`${API_ORIGIN}${path}`, {
      method: 'GET',
      cache: 'no-store',
      credentials: 'omit',
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28' },
    })
  } catch {
    throw new Error('GitHub could not be reached, so the token was not saved. Check the connection and try again.')
  }
  if (response.url && !response.url.startsWith(`${API_ORIGIN}/`)) throw new Error('GitHub sent this somewhere unexpected, so the token was not saved.')
  if (response.ok) return
  if (response.status === 401) throw new Error('GitHub did not accept this token. Check that it was copied whole and has not expired.')
  if ((response.status === 403 || response.status === 429) && response.headers.get('x-ratelimit-remaining') === '0') {
    throw new Error("GitHub's hourly limit is used up, so the token could not be checked. Try again later.")
  }
  if (named && (response.status === 403 || response.status === 404)) {
    throw new Error(`This token cannot read ${named.owner}/${named.repo}. Give it read-only Contents access to that repo.`)
  }
  throw new Error(`GitHub could not check the token (${response.status}).`)
}

export function createGithubRepoSourceBlock(deps: GithubSourceDepsBlock) {
  const loaded = new Map<string, LoadedRepo>()
  const checking = new Map<string, Promise<LoadedRepo>>()
  const fetching = new Map<string, Promise<Uint8Array>>()
  const watchers = new Map<string, Set<() => void>>()
  let stopShown: (() => void) | null = null
  let running = 0
  const queue: Array<() => void> = []

  async function limited<T>(work: () => Promise<T>): Promise<T> {
    if (running >= MAX_REQUESTS_AT_ONCE) await new Promise<void>(resolve => queue.push(resolve))
    else running += 1
    try {
      return await work()
    } finally {
      const next = queue.shift()
      if (next) next()
      else running -= 1
    }
  }

  async function request(path: string, etag?: string | null): Promise<{ status: number; body: unknown; etag: string | null }> {
    const token = await deps.token()
    if (!token) throw new Error('Add a GitHub token in Settings to read this repo.')
    const response = await limited(async () => {
      try {
        return await deps.fetch(`${API_ORIGIN}${path}`, {
          method: 'GET',
          cache: 'no-store',
          credentials: 'omit',
          headers: {
            Accept: 'application/vnd.github+json',
            Authorization: `Bearer ${token}`,
            'X-GitHub-Api-Version': '2022-11-28',
            ...(etag ? { 'If-None-Match': etag } : {}),
          },
        })
      } catch {
        throw new Error('GitHub could not be reached. Check the connection.')
      }
    })
    if (response.url && !response.url.startsWith(`${API_ORIGIN}/`)) throw new Error('GitHub sent this somewhere unexpected, so it was not read.')
    if (response.status === 304) return { status: 304, body: null, etag: etag ?? null }
    if (response.status === 401) throw new Error('GitHub did not accept the token. Check it in Settings.')
    if ((response.status === 403 || response.status === 429) && response.headers.get('x-ratelimit-remaining') === '0') {
      const reset = Number(response.headers.get('x-ratelimit-reset'))
      const when = Number.isFinite(reset) && reset > 0 ? ` Try again after ${new Date(reset * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.` : ''
      throw new Error(`GitHub's hourly limit is used up.${when}`)
    }
    if (response.status === 403) throw new Error('This token is not allowed to read that repo.')
    if (response.status === 404) throw new Error('GitHub cannot find that with this token. Check the name, and that the token covers this repo.')
    if (!response.ok) throw new Error(`GitHub could not answer (${response.status}).`)
    try {
      return { status: response.status, body: await response.json(), etag: response.headers.get('etag') }
    } catch {
      throw new Error('GitHub sent an answer that could not be read.')
    }
  }

  const repoPath = (repo: GithubLinkedRepoBlock) => `/repos/${repo.owner}/${repo.repo}`

  function configured(id: string): GithubLinkedRepoBlock {
    const repo = deps.repos().find(item => githubFolderIdBlock(item) === id)
    if (!repo) throw new Error('That linked folder is no longer set up.')
    return repo
  }

  async function check(id: string, repo: GithubLinkedRepoBlock, current: LoadedRepo | null): Promise<LoadedRepo> {
    const branchPath = repo.branch.split('/').map(encodeURIComponent).join('/')
    const branch = await request(`${repoPath(repo)}/branches/${branchPath}`, current?.row.etag)
    if (branch.status === 304 && current) return { ...current, checkedAt: deps.now(), problem: null }
    const commit = (branch.body as { commit?: { sha?: unknown; commit?: { tree?: { sha?: unknown }; committer?: { date?: unknown } } } } | null)?.commit
    const commitSha = commit?.sha
    const treeSha = commit?.commit?.tree?.sha
    if (typeof commitSha !== 'string' || !SHA.test(commitSha) || typeof treeSha !== 'string' || !SHA.test(treeSha)) {
      throw new Error('GitHub sent an answer that could not be read.')
    }
    if (current && current.row.commitSha === commitSha) {
      return { ...current, row: { ...current.row, etag: branch.etag }, checkedAt: deps.now(), problem: null }
    }
    const tree = (await request(`${repoPath(repo)}/git/trees/${treeSha}?recursive=1`)).body as { tree?: unknown; truncated?: unknown } | null
    if (tree?.truncated) throw new Error('This repo has too many files to list in one go, so it cannot be read here yet.')
    const committed = Date.parse(String(commit?.commit?.committer?.date ?? ''))
    const row: GithubTreeRowBlock = {
      id,
      branch: repo.branch,
      commitSha,
      committedAt: Number.isFinite(committed) ? committed : deps.now(),
      etag: branch.etag,
      files: githubTreeFilesBlock(tree?.tree),
    }
    await deps.store.putTree(row)
    return { row, index: githubTreeIndexBlock(row.files), checkedAt: deps.now(), problem: null }
  }

  /** The repo's file list: the held copy when it was checked lately or GitHub cannot be reached, a fresh one otherwise. */
  async function ensure(id: string, force = false): Promise<LoadedRepo> {
    const repo = configured(id)
    let current = loaded.get(id) ?? null
    if (!current) {
      const row = await deps.store.getTree(id)
      if (row && row.branch === repo.branch) current = { row, index: githubTreeIndexBlock(row.files), checkedAt: 0, problem: null }
    }
    if (current && !force && deps.now() - current.checkedAt < RECHECK_AFTER_MS) return current
    const pending = checking.get(id)
    if (pending) return pending
    const held = current
    const work = (async () => {
      let next: LoadedRepo
      try {
        next = await check(id, repo, held)
      } catch (err) {
        if (!held) throw err
        // Still readable from the device. The check waits its turn again, so a page offline does not ask per file.
        next = { ...held, checkedAt: deps.now(), problem: err instanceof Error ? err.message : 'GitHub could not be reached.' }
      }
      loaded.set(id, next)
      if (held && held.row.commitSha !== next.row.commitSha) watchers.get(id)?.forEach(notify => notify())
      return next
    })().finally(() => { checking.delete(id) })
    checking.set(id, work)
    return work
  }

  async function fetchBlob(repo: GithubLinkedRepoBlock, sha: string, size: number): Promise<Uint8Array> {
    const held = await deps.store.getBlob(sha)
    if (held) return held
    const pending = fetching.get(sha)
    if (pending) return pending
    const work = (async () => {
      let body: { content?: unknown; encoding?: unknown } | null
      try {
        body = (await request(`${repoPath(repo)}/git/blobs/${sha}`)).body as typeof body
      } catch (err) {
        if (err instanceof Error && /could not be reached/.test(err.message)) throw new Error('This file has not been opened on this device before, and GitHub cannot be reached right now.')
        throw err
      }
      if (!body || body.encoding !== 'base64' || typeof body.content !== 'string') throw new Error('GitHub sent an answer that could not be read.')
      const bytes = deps.decodeBase64(body.content.replace(/\s+/g, ''))
      if (bytes.byteLength !== size) throw new Error('This file did not arrive whole. Try again.')
      await deps.store.putBlob(sha, bytes)
      return bytes
    })().finally(() => { fetching.delete(sha) })
    fetching.set(sha, work)
    return work
  }

  async function readBytes(id: string, relPath: string, kind: LinkedCodeReadKindBlock): Promise<Uint8Array> {
    const { index } = await ensure(id)
    const entry = describeGithubTreePathBlock(index, relPath)
    if (entry.type !== 'file') throw new Error('That is not a file.')
    assertLinkedCodeReadableBlock(relPath.split('/').pop() ?? '', entry.size, kind)
    return fetchBlob(configured(id), entry.sha, entry.size)
  }

  const recheckWatched = () => {
    for (const id of watchers.keys()) void ensure(id).catch(() => undefined)
  }

  return {
    list(): GithubLinkedFolderRowBlock[] {
      return deps.repos().map(repo => ({ id: githubFolderIdBlock(repo), path: githubFolderPathBlock(repo), kind: 'code' as const, available: true }))
    },

    repos(): Array<GithubLinkedRepoBlock & { id: string }> {
      return deps.repos().map(repo => ({ ...repo, id: githubFolderIdBlock(repo) }))
    },

    /** Checks the repo with GitHub and adds it, on its default branch unless one is named. */
    async addRepo(input: string, branchInput = ''): Promise<void> {
      const repo = parseGithubRepoBlock(input)
      if (!repo) throw new Error('Write the repo as owner/name, like octocat/hello-world.')
      const named = branchInput.trim()
      if (named && !BRANCH.test(named)) throw new Error('That branch name cannot be used.')
      const repos = deps.repos()
      if (repos.some(item => sameRepo(item, repo))) throw new Error('That repo is already linked.')
      const found = (await request(`/repos/${repo.owner}/${repo.repo}`)).body as { default_branch?: unknown; name?: unknown; owner?: { login?: unknown } } | null
      const branch = named || (typeof found?.default_branch === 'string' ? found.default_branch : '')
      if (!BRANCH.test(branch)) throw new Error('GitHub did not say which branch to read. Name one.')
      // GitHub's own spelling, so the repo's name matches what records call it.
      const exact = parseGithubRepoBlock(`${typeof found?.owner?.login === 'string' ? found.owner.login : repo.owner}/${typeof found?.name === 'string' ? found.name : repo.repo}`) ?? repo
      const next: GithubLinkedRepoBlock = { ...exact, branch }
      deps.saveRepos([...repos, next])
      await ensure(githubFolderIdBlock(next), true)
    },

    /** Unlinks a repo and deletes what was downloaded from it, except files another linked repo also holds. */
    async removeRepo(id: string): Promise<void> {
      deps.saveRepos(deps.repos().filter(repo => githubFolderIdBlock(repo) !== id))
      loaded.delete(id)
      const gone = await deps.store.getTree(id)
      await deps.store.deleteTree(id)
      if (!gone) return
      const kept = new Set((await deps.store.listTrees()).flatMap(row => row.files.map(file => file[1])))
      await deps.store.deleteBlobs(gone.files.map(file => file[1]).filter(sha => !kept.has(sha)))
    },

    /** Deletes what was downloaded from repos that are no longer in the list, after the list changed somewhere else. */
    async forgetUnlisted(): Promise<void> {
      const listed = new Set(deps.repos().map(githubFolderIdBlock))
      const trees = await deps.store.listTrees()
      const gone = trees.filter(row => !listed.has(row.id))
      if (gone.length === 0) return
      const kept = new Set(trees.filter(row => listed.has(row.id)).flatMap(row => row.files.map(file => file[1])))
      for (const row of gone) {
        loaded.delete(row.id)
        await deps.store.deleteTree(row.id)
        await deps.store.deleteBlobs(row.files.map(file => file[1]).filter(sha => !kept.has(sha)))
      }
    },

    /** Deletes everything downloaded. Used when the token is removed. */
    async forgetDownloads(): Promise<void> {
      loaded.clear()
      await deps.store.clear()
    },

    async describe(id: string, relPath: string): Promise<{ type: 'file'; size: number } | { type: 'folder'; folders: string[]; files: Array<{ name: string; size: number }> }> {
      const entry = describeGithubTreePathBlock((await ensure(id)).index, relPath)
      return entry.type === 'file' ? { type: 'file', size: entry.size } : entry
    },

    readBytes,

    /** A file as text. Binary files and files that look like they hold a key are refused. */
    async readText(id: string, relPath: string, kind: 'text' | 'data'): Promise<string> {
      return linkedCodeCheckedTextBlock(await readBytes(id, relPath, kind))
    },

    /** Git keeps no time per file, so a file's time is its branch's newest commit. */
    async stat(id: string, relPath: string): Promise<{ mtime: number; ctime: number; size: number }> {
      const { index, row } = await ensure(id)
      const entry = describeGithubTreePathBlock(index, relPath)
      if (entry.type !== 'file') throw new Error('That is not a file.')
      return { mtime: row.committedAt, ctime: row.committedAt, size: entry.size }
    },

    /** Asks GitHub now, whatever was checked lately. */
    async refresh(id: string): Promise<GithubRepoStatusBlock> {
      const next = await ensure(id, true)
      return { commitSha: next.row.commitSha, committedAt: next.row.committedAt, problem: next.problem }
    },

    /** What the device holds, without asking GitHub. */
    async status(id: string): Promise<GithubRepoStatusBlock> {
      const held = loaded.get(id)
      if (held) return { commitSha: held.row.commitSha, committedAt: held.row.committedAt, problem: held.problem }
      const row = await deps.store.getTree(id)
      return { commitSha: row?.commitSha ?? null, committedAt: row?.committedAt ?? null, problem: null }
    },

    /**
     * Calls `onChange` when the repo's branch has a new commit. There is no
     * timer: the branch is asked about when the app comes back to the front,
     * and whenever a page reads from it after the wait above.
     */
    watch(id: string, onChange: () => void): () => void {
      const set = watchers.get(id) ?? new Set()
      set.add(onChange)
      watchers.set(id, set)
      if (!stopShown) stopShown = deps.whenShown(recheckWatched)
      return () => {
        set.delete(onChange)
        if (set.size === 0) watchers.delete(id)
        if (watchers.size === 0 && stopShown) {
          stopShown()
          stopShown = null
        }
      }
    },
  }
}

export type GithubRepoSourceBlock = ReturnType<typeof createGithubRepoSourceBlock>
