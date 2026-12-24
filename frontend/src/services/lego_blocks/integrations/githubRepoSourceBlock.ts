import {
  checkGithubTokenBlock,
  createGithubRepoSourceBlock,
  parseGithubLinkedReposBlock,
  type GithubLinkedFolderRowBlock,
  type GithubLinkedRepoBlock,
  type GithubRepoStatusBlock,
} from '../../../../electron/src/lego_blocks/githubRepoSourceCoreBlock'
import { githubSourceDexieStoreBlock } from '@/services/lego_blocks/integrations/githubRepoCacheBlock'
import {
  clearPageGithubTokenBlock,
  isPageGithubTokenUnmovedBlock,
  readPageGithubTokenBlock,
  savePageGithubTokenBlock,
} from '@/services/lego_blocks/integrations/githubTokenStoreBlock'
import { base64ToBytesBlock } from '@/services/lego_blocks/units/byteEncodingBlock'
import { githubFolderIdBlock, githubFolderPathBlock, parseGithubRepoBlock } from '../../../../electron/src/lego_blocks/githubRepoTreeBlock'
import type { LinkedCodeReadKindBlock } from '../../../../electron/src/lego_blocks/linkedCodeRulesBlock'
import { getJsonStorageItem, setJsonStorageItem, STORAGE_KEYS } from '@/services/lego_blocks/units/storageKeyBlock'

// Linked GitHub repos, as the renderer uses them. The reading itself is in
// electron/src/lego_blocks/githubRepoSourceCoreBlock.ts, and who runs it
// depends on the platform:
//  - on the iPad the renderer runs it, with the token in the Keychain (githubTokenStoreBlock.ts);
//  - in the desktop app the main process runs it and holds the token, and this
//    file only passes names across. The renderer never sees the token there.
// The list of repos is the same on both: it is kept in local storage and roams
// between devices (vaultUiPreferencesOrch), so a repo the desktop found from a
// linked folder's git remote shows up on the iPad without being typed.
// See docs/contracts/SECURITY.md.

export { createGithubRepoSourceBlock, parseGithubLinkedReposBlock }
export type { GithubLinkedFolderRowBlock, GithubLinkedRepoBlock, GithubRepoStatusBlock }

type Entry = { type: 'file'; size: number } | { type: 'folder'; folders: string[]; files: Array<{ name: string; size: number }> }

export interface GithubLinkedSourceBlock {
  list(): GithubLinkedFolderRowBlock[]
  repos(): Array<GithubLinkedRepoBlock & { id: string }>
  addRepo(input: string, branch?: string): Promise<void>
  removeRepo(id: string): Promise<void>
  /** Deletes what was downloaded from repos no longer in the list, after the list changed somewhere else. */
  forgetUnlisted(): Promise<void>
  describe(id: string, relPath: string): Promise<Entry>
  readBytes(id: string, relPath: string, kind: LinkedCodeReadKindBlock): Promise<Uint8Array>
  readText(id: string, relPath: string, kind: 'text' | 'data'): Promise<string>
  stat(id: string, relPath: string): Promise<{ mtime: number; ctime: number; size: number }>
  refresh(id: string): Promise<GithubRepoStatusBlock>
  status(id: string): Promise<GithubRepoStatusBlock>
  watch(id: string, onChange: () => void): () => void
  /** `unmoved`: still in the app's own storage, because the Keychain would not take it. */
  tokenHint(): Promise<{ saved: boolean; hint: string; unmoved?: boolean }>
  saveToken(token: string): Promise<void>
  /** Removes the token and everything downloaded with it. The repo list stays, so a new token brings it back. */
  clearToken(): Promise<void>
}

const readRepos = () => parseGithubLinkedReposBlock(getJsonStorageItem<unknown>(STORAGE_KEYS.githubSourceRepos, []))
const saveRepos = (repos: GithubLinkedRepoBlock[]) => setJsonStorageItem(STORAGE_KEYS.githubSourceRepos, repos)
const sameRepo = (a: { owner: string; repo: string }, b: { owner: string; repo: string }) =>
  a.owner.toLowerCase() === b.owner.toLowerCase() && a.repo.toLowerCase() === b.repo.toLowerCase()

const whenShown = (callback: () => void) => {
  const onShown = () => { if (document.visibilityState === 'visible') callback() }
  document.addEventListener('visibilitychange', onShown)
  return () => document.removeEventListener('visibilitychange', onShown)
}

/**
 * The list after the desktop looked at its linked code folders: one row per
 * folder that is a clone of a GitHub repo, marked as found, then whatever was
 * typed by hand and is not one of those. A found row whose folder was unlinked
 * goes away. Null when nothing changed.
 */
export function githubReposWithFoundBlock(current: GithubLinkedRepoBlock[], found: Array<{ owner: string; repo: string; branch: string }>): GithubLinkedRepoBlock[] | null {
  const auto = parseGithubLinkedReposBlock(found.map(repo => ({ ...repo, auto: true })))
    .filter((repo, at, all) => all.findIndex(other => sameRepo(other, repo)) === at)
  const typed = current.filter(repo => !repo.auto && !auto.some(other => sameRepo(other, repo)))
  const next = [...auto, ...typed]
  return JSON.stringify(next) === JSON.stringify(current) ? null : next
}

/** The iPad's source: this renderer does the reading. */
function localGithubSourceBlock(): GithubLinkedSourceBlock {
  const core = createGithubRepoSourceBlock({
    fetch: (url, init) => fetch(url, init),
    store: githubSourceDexieStoreBlock,
    token: readPageGithubTokenBlock,
    decodeBase64: base64ToBytesBlock,
    repos: readRepos,
    saveRepos,
    now: () => Date.now(),
    whenShown,
  })
  return {
    ...core,
    async tokenHint() {
      const token = await readPageGithubTokenBlock() ?? ''
      return { saved: token.length > 0, hint: token.length >= 12 ? `…${token.slice(-4)}` : '', unmoved: isPageGithubTokenUnmovedBlock() }
    },
    async saveToken(input) {
      const token = input.trim()
      if (token.length < 20 || token.length > 400 || !/^[\w-]+$/.test(token)) throw new Error('That does not look like a GitHub token.')
      // Kept only after GitHub accepts it; a refused one leaves the saved token as it was.
      await checkGithubTokenBlock((url, init) => fetch(url, init), token, readRepos()[0] ?? null)
      await savePageGithubTokenBlock(token)
    },
    async clearToken() {
      await clearPageGithubTokenBlock()
      await core.forgetDownloads()
    },
  }
}

type DesktopApi = NonNullable<typeof window.electronAPI>
const plain = (err: unknown): Error => new Error(err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : 'That did not work.')

/** The desktop's source: main does the reading and holds the token. Null on a build of the app without it. */
function desktopGithubSourceBlock(api: DesktopApi): GithubLinkedSourceBlock | null {
  const { githubSourceTokenStatus, githubSourceTokenSave, githubSourceTokenClear, githubSourceResolve, githubSourceKeepOnly, githubSourceDescribe, githubSourceReadText, githubSourceReadBytes, githubSourceStat, githubSourceRefresh, githubSourceStatus } = api
  if (!githubSourceTokenStatus || !githubSourceTokenSave || !githubSourceTokenClear || !githubSourceResolve || !githubSourceKeepOnly || !githubSourceDescribe || !githubSourceReadText || !githubSourceReadBytes || !githubSourceStat || !githubSourceRefresh || !githubSourceStatus) return null
  const named = (id: string) => {
    const repo = readRepos().find(item => githubFolderIdBlock(item) === id)
    if (!repo) throw new Error('That linked folder is no longer set up.')
    return { owner: repo.owner, repo: repo.repo, branch: repo.branch }
  }
  const call = <T>(work: () => Promise<T>) => work().catch((err) => { throw plain(err) })
  const names = (repos: GithubLinkedRepoBlock[]) => repos.map(({ owner, repo, branch }) => ({ owner, repo, branch }))
  const watchers = new Map<string, { last: string | null; notify: Set<() => void> }>()
  let stopShown: (() => void) | null = null
  const recheck = () => {
    for (const [id, watched] of watchers) {
      void call(() => githubSourceRefresh(named(id))).then((status) => {
        if (watched.last && status.commitSha && status.commitSha !== watched.last) watched.notify.forEach(notify => notify())
        watched.last = status.commitSha ?? watched.last
      }).catch(() => undefined)
    }
  }
  return {
    list: () => readRepos().map(repo => ({ id: githubFolderIdBlock(repo), path: githubFolderPathBlock(repo), kind: 'code' as const, available: true })),
    repos: () => readRepos().map(repo => ({ ...repo, id: githubFolderIdBlock(repo) })),
    async addRepo(input, branch = '') {
      const typed = parseGithubRepoBlock(input)
      if (!typed) throw new Error('Write the repo as owner/name, like octocat/hello-world.')
      if (readRepos().some(repo => sameRepo(repo, typed))) throw new Error('That repo is already linked.')
      const found = await call(() => githubSourceResolve(input, branch))
      saveRepos([...readRepos(), found])
    },
    async removeRepo(id) {
      const next = readRepos().filter(repo => githubFolderIdBlock(repo) !== id)
      saveRepos(next)
      await call(() => githubSourceKeepOnly(names(next)))
    },
    forgetUnlisted: () => call(() => githubSourceKeepOnly(names(readRepos()))),
    describe: (id, relPath) => call(() => githubSourceDescribe(named(id), relPath)),
    readBytes: async (id, relPath) => base64ToBytesBlock(await call(() => githubSourceReadBytes(named(id), relPath))),
    readText: (id, relPath, kind) => call(() => githubSourceReadText(named(id), relPath, kind)),
    stat: (id, relPath) => call(() => githubSourceStat(named(id), relPath)),
    refresh: id => call(() => githubSourceRefresh(named(id))),
    status: id => call(() => githubSourceStatus(named(id))),
    watch(id, onChange) {
      const watched = watchers.get(id) ?? { last: null, notify: new Set<() => void>() }
      watched.notify.add(onChange)
      watchers.set(id, watched)
      if (!watched.last) void call(() => githubSourceStatus(named(id))).then((status) => { watched.last = status.commitSha }).catch(() => undefined)
      if (!stopShown) stopShown = whenShown(recheck)
      return () => {
        watched.notify.delete(onChange)
        if (watched.notify.size === 0) watchers.delete(id)
        if (watchers.size === 0 && stopShown) {
          stopShown()
          stopShown = null
        }
      }
    },
    tokenHint: () => call(() => githubSourceTokenStatus()),
    saveToken: async (token) => { await call(() => githubSourceTokenSave(token)) },
    clearToken: async () => { await call(() => githubSourceTokenClear()) },
  }
}

let source: GithubLinkedSourceBlock | null | undefined

/** The app's one source for this platform, or null in a desktop build that has none. */
export function getGithubRepoSourceBlock(): GithubLinkedSourceBlock | null {
  if (source === undefined) source = window.electronAPI ? desktopGithubSourceBlock(window.electronAPI) : localGithubSourceBlock()
  return source
}

let foundAt = 0

/**
 * On the desktop, brings the list in line with the linked code folders: each
 * folder that is a clone of a GitHub repo is in the list without being typed.
 * Asked at most every half minute, and at once when `now` is set (after a
 * folder is linked or unlinked). A no-op anywhere else.
 */
export async function findGithubReposFromLinkedFoldersBlock(now = false): Promise<void> {
  const api = window.electronAPI
  if (!api?.linkedFoldersCodeRemotes || !api.githubSourceKeepOnly) return
  if (!now && Date.now() - foundAt < 30_000) return
  foundAt = Date.now()
  const next = githubReposWithFoundBlock(readRepos(), await api.linkedFoldersCodeRemotes())
  if (!next) return
  saveRepos(next)
  await api.githubSourceKeepOnly(next.map(({ owner, repo, branch }) => ({ owner, repo, branch }))).catch(() => undefined)
}
