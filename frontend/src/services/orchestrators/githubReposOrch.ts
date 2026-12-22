import { githubLinkedSourceOrch } from '@/services/orchestrators/linkedFoldersOrch'
import { pullRoamedGithubSourceReposOrch } from '@/services/orchestrators/vaultUiPreferencesOrch'
import { IS_STATIC_WEB_BUILD_BLOCK } from '@/services/lego_blocks/units/staticWebBuildBlock'

// Settings' way to look after the GitHub repos read as linked code folders.
// The list of repos is shared between devices; the token is not. Each device
// keeps its own, and it is never shown again, only its last four characters.

export interface GithubRepoRowOrch {
  id: string
  owner: string
  repo: string
  branch: string
  /** True when the desktop found the repo from a linked folder, so it cannot be removed by hand. */
  auto: boolean
  /** The commit this device holds, or null before the first read. */
  commitSha: string | null
  committedAt: number | null
  problem: string | null
}

export interface GithubReposStateOrch {
  /** `unmoved`: on the iPad, still in the app's own storage because the Keychain would not take it. */
  token: { saved: boolean; hint: string; unmoved?: boolean }
  repos: GithubRepoRowOrch[]
  /** True in the desktop app, where a folder on disk is read first and GitHub stands in for one that cannot be reached. */
  desktop: boolean
}

/** Whether this build reads code folders from GitHub. The static web build reaches no other host. */
export function isGithubReposOfferedOrch(): boolean {
  if (typeof window === 'undefined' || IS_STATIC_WEB_BUILD_BLOCK) return false
  return !window.electronAPI || Boolean(window.electronAPI.githubSourceTokenStatus)
}

async function source() {
  const found = await githubLinkedSourceOrch()
  if (!found) throw new Error('GitHub repos cannot be read in this build of the app.')
  return found
}

export async function loadGithubReposOrch(): Promise<GithubReposStateOrch> {
  const repos = await source()
  const { findGithubReposFromLinkedFoldersBlock } = await import('@/services/lego_blocks/integrations/githubRepoSourceBlock')
  // The desktop reads its linked folders; any other device takes the list the desktop shared.
  await findGithubReposFromLinkedFoldersBlock(true).catch(() => undefined)
  if (!window.electronAPI && await pullRoamedGithubSourceReposOrch()) await repos.forgetUnlisted().catch(() => undefined)
  const token = await repos.tokenHint()
  return {
    token,
    desktop: Boolean(window.electronAPI),
    repos: await Promise.all(repos.repos().map(async repo => ({
      id: repo.id,
      owner: repo.owner,
      repo: repo.repo,
      branch: repo.branch,
      auto: repo.auto === true,
      ...(await repos.status(repo.id).catch(() => ({ commitSha: null, committedAt: null, problem: null }))),
    }))),
  }
}

export async function saveGithubTokenOrch(token: string): Promise<void> {
  await (await source()).saveToken(token)
}

/** Removes the token and deletes everything downloaded with it. */
export async function clearGithubTokenOrch(): Promise<void> {
  await (await source()).clearToken()
}

export async function addGithubRepoOrch(name: string, branch: string): Promise<void> {
  await (await source()).addRepo(name, branch)
}

export async function removeGithubRepoOrch(id: string): Promise<void> {
  await (await source()).removeRepo(id)
}

/** Asks GitHub for the branch's newest commit now. Throws only when nothing is held and GitHub cannot be reached. */
export async function refreshGithubRepoOrch(id: string): Promise<void> {
  await (await source()).refresh(id)
}
