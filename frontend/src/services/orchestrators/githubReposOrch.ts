import { githubLinkedSourceOrch } from '@/services/orchestrators/linkedFoldersOrch'
import { IS_STATIC_WEB_BUILD_BLOCK } from '@/services/lego_blocks/units/staticWebBuildBlock'

// Settings' way to link GitHub repos as code folders, where the desktop's
// folders on disk cannot be reached. The token is saved on this device only and
// is never shown again, only its last four characters.

export interface GithubRepoRowOrch {
  id: string
  owner: string
  repo: string
  branch: string
  /** The commit this device holds, or null before the first read. */
  commitSha: string | null
  committedAt: number | null
  problem: string | null
}

export interface GithubReposStateOrch {
  token: { saved: boolean; hint: string }
  repos: GithubRepoRowOrch[]
}

/** Whether this build reads code folders from GitHub. The desktop app reads the disk and the static web build reaches no other host. */
export function isGithubReposOfferedOrch(): boolean {
  return typeof window !== 'undefined' && !window.electronAPI?.linkedFoldersList && !IS_STATIC_WEB_BUILD_BLOCK
}

async function source() {
  const found = await githubLinkedSourceOrch()
  if (!found) throw new Error('GitHub repos are linked on the iPad. The desktop app links folders on disk.')
  return found
}

export async function loadGithubReposOrch(): Promise<GithubReposStateOrch> {
  const [repos, { githubTokenHintBlock }] = await Promise.all([source(), import('@/services/lego_blocks/integrations/githubRepoSourceBlock')])
  return {
    token: githubTokenHintBlock(),
    repos: await Promise.all(repos.repos().map(async repo => ({ ...repo, ...(await repos.status(repo.id)) }))),
  }
}

export async function saveGithubTokenOrch(token: string): Promise<void> {
  (await import('@/services/lego_blocks/integrations/githubRepoSourceBlock')).saveGithubTokenBlock(token)
}

/** Removes the token and deletes everything downloaded with it. */
export async function clearGithubTokenOrch(): Promise<void> {
  await (await import('@/services/lego_blocks/integrations/githubRepoSourceBlock')).clearGithubTokenBlock()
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
