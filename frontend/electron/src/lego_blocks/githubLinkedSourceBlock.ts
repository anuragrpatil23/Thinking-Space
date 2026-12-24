import { app, net } from 'electron';
import path from 'path';
import { checkGithubTokenBlock, createGithubRepoSourceBlock, parseGithubLinkedReposBlock, type GithubLinkedRepoBlock } from './githubRepoSourceCoreBlock';
import { createGithubSourceDiskStoreBlock } from './githubSourceDiskStoreBlock';
import { githubFolderIdBlock, parseGithubRepoBlock } from './githubRepoTreeBlock';
import { clearGithubTokenBlock, githubTokenHintBlock, isGithubTokenShapeBlock, readGithubTokenBlock, saveGithubTokenBlock } from './githubTokenStoreBlock';

// The desktop's reader for linked GitHub repos. Main is the trust boundary
// here as everywhere: it holds the token, makes every request, applies the
// code-folder rules and keeps the cache. The renderer names a repo by owner,
// name and branch, each checked, and a path inside it. It never passes a URL
// and never sees the token. See docs/contracts/SECURITY.md.

let token: string | null | undefined;
const known = new Map<string, GithubLinkedRepoBlock>();

const source = createGithubRepoSourceBlock({
  fetch: (url, init) => net.fetch(url, init) as unknown as Promise<Response>,
  store: createGithubSourceDiskStoreBlock(path.join(app.getPath('userData'), 'github-source')),
  token: () => token ?? null,
  decodeBase64: (text) => {
    const bytes = Buffer.from(text, 'base64');
    return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  },
  repos: () => [...known.values()],
  saveRepos: (repos) => {
    known.clear();
    for (const repo of repos) known.set(githubFolderIdBlock(repo), repo);
  },
  now: () => Date.now(),
  // The renderer asks again when its window comes to the front; main keeps no listener.
  whenShown: () => () => {},
});

/** A public repo needs no token: one that cannot be read now is asked for again the next time, and Settings says why. */
async function ready(): Promise<void> {
  if (token === undefined) token = await readGithubTokenBlock().catch(() => undefined);
}

/** The repo a renderer named, checked, as the id the source knows it by. */
async function repoIdOf(raw: unknown): Promise<string> {
  await ready();
  const [repo] = parseGithubLinkedReposBlock([raw]);
  if (!repo) throw new Error('That repo is not valid.');
  const id = githubFolderIdBlock(repo);
  known.set(id, repo);
  return id;
}

const relPathOf = (value: unknown): string => {
  if (typeof value !== 'string') throw new Error('That path is not inside the linked folder.');
  return value;
};

export const githubLinkedSourceMainBlock = {
  async tokenStatus() {
    if (token === undefined) token = await readGithubTokenBlock();
    return githubTokenHintBlock(token);
  },
  /** Keeps a new token only after GitHub accepts it; a refused one leaves the saved token as it was. */
  async tokenSave(input: unknown) {
    const typed = typeof input === 'string' ? input.trim() : input;
    if (!isGithubTokenShapeBlock(typed)) throw new Error('That does not look like a GitHub token.');
    await checkGithubTokenBlock((url, init) => net.fetch(url, init) as unknown as Promise<Response>, typed, [...known.values()][0] ?? null);
    await saveGithubTokenBlock(typed);
    token = await readGithubTokenBlock();
    return githubTokenHintBlock(token);
  },
  /** Removes the token and deletes everything downloaded with it. */
  async tokenClear() {
    await clearGithubTokenBlock();
    token = null;
    await source.forgetDownloads();
    return githubTokenHintBlock(null);
  },
  /** Checks a typed repo with GitHub and returns it under GitHub's own spelling, on its default branch unless one is named. */
  async resolve(input: unknown, branch: unknown): Promise<GithubLinkedRepoBlock> {
    await ready();
    if (typeof input !== 'string' || (branch !== undefined && typeof branch !== 'string')) throw new Error('Write the repo as owner/name.');
    const named = parseGithubRepoBlock(input);
    if (!named) throw new Error('Write the repo as owner/name, like octocat/hello-world.');
    const same = (repo: GithubLinkedRepoBlock) => repo.owner.toLowerCase() === named.owner.toLowerCase() && repo.repo.toLowerCase() === named.repo.toLowerCase();
    // Main's memory of it is dropped first, so the check with GitHub always runs. The renderer keeps the list and decides what is a duplicate.
    for (const [id, repo] of [...known]) if (same(repo)) known.delete(id);
    await source.addRepo(input, typeof branch === 'string' ? branch : '');
    const added = [...known.values()].find(same);
    if (!added) throw new Error('That repo could not be added.');
    return { owner: added.owner, repo: added.repo, branch: added.branch };
  },
  /** The renderer's whole list. Downloads from any repo not in it are deleted. */
  async keepOnly(raw: unknown): Promise<void> {
    await ready();
    const repos = parseGithubLinkedReposBlock(raw);
    known.clear();
    for (const repo of repos) known.set(githubFolderIdBlock(repo), repo);
    await source.forgetUnlisted();
  },
  async describe(repo: unknown, relPath: unknown) {
    return source.describe(await repoIdOf(repo), relPathOf(relPath));
  },
  async readText(repo: unknown, relPath: unknown, kind: unknown) {
    if (kind !== 'text' && kind !== 'data') throw new Error('That is not a way to read a file.');
    return source.readText(await repoIdOf(repo), relPathOf(relPath), kind);
  },
  /** A picture, as base64. */
  async readBytes(repo: unknown, relPath: unknown) {
    return Buffer.from(await source.readBytes(await repoIdOf(repo), relPathOf(relPath), 'image')).toString('base64');
  },
  async stat(repo: unknown, relPath: unknown) {
    return source.stat(await repoIdOf(repo), relPathOf(relPath));
  },
  async refresh(repo: unknown) {
    return source.refresh(await repoIdOf(repo));
  },
  async status(repo: unknown) {
    return source.status(await repoIdOf(repo));
  },
};
