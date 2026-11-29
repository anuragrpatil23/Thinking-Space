import { mkdir, mkdtemp, rm, symlink, writeFile } from 'fs/promises'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createGithubSourceDiskStoreBlock } from '../electron/src/lego_blocks/githubSourceDiskStoreBlock'
import { defaultBranchInOriginHeadBlock, githubOriginInGitConfigBlock, readLinkedFolderGitRemoteBlock } from '../electron/src/lego_blocks/linkedFolderGitRemoteBlock'
import { githubReposWithFoundBlock } from '../src/services/lego_blocks/integrations/githubRepoSourceBlock'
import { mergeLinkedFolderRowsBlock } from '../src/services/lego_blocks/units/linkedFolderRowsBlock'
import { normalizeGithubSourceReposPreferenceBlock } from '../src/services/lego_blocks/units/vaultUiPreferencesBlock'

const config = (url: string) => `[core]\n\tbare = false\n[remote "upstream"]\n\turl = git@github.com:other/thing.git\n[remote "origin"]\n\turl = ${url}\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n[branch "main"]\n\tremote = origin\n`

let base: string
beforeEach(async () => { base = await mkdtemp(path.join(os.tmpdir(), 'gitremote-')) })
afterEach(async () => { await rm(base, { recursive: true, force: true }) })

describe('linkedFolderGitRemoteBlock', () => {
  it('finds the origin on github.com in every form git writes it, and returns names only', () => {
    for (const url of ['git@github.com:octocat/intro.git', 'https://github.com/octocat/intro.git', 'https://github.com/octocat/intro', 'ssh://git@github.com/octocat/intro.git', 'https://someone:ghp_secretsecretsecret@github.com/octocat/intro.git']) {
      expect(githubOriginInGitConfigBlock(config(url)), url).toEqual({ owner: 'octocat', repo: 'intro' })
    }
    for (const url of ['git@gitlab.com:octocat/intro.git', 'https://github.com.evil.example/octocat/intro.git', 'https://evil.example/github.com/octocat/intro', '/local/path/intro', 'https://github.com/octocat/intro/extra']) {
      expect(githubOriginInGitConfigBlock(config(url)), url).toBeNull()
    }
    expect(githubOriginInGitConfigBlock('[remote "upstream"]\n\turl = git@github.com:other/thing.git\n')).toBeNull()
  })

  it('reads the default branch, and refuses a branch that could climb', () => {
    expect(defaultBranchInOriginHeadBlock('ref: refs/remotes/origin/main\n')).toBe('main')
    expect(defaultBranchInOriginHeadBlock('ref: refs/remotes/origin/release/2.x\n')).toBe('release/2.x')
    expect(defaultBranchInOriginHeadBlock('ref: refs/remotes/origin/../../x')).toBeNull()
    expect(defaultBranchInOriginHeadBlock('b8393a69dd7253bb17a3649aaa34be6e9dee2e76')).toBeNull()
  })

  it('reads a clone on disk, and nothing from a folder that is not one', async () => {
    const repo = path.join(base, 'intro')
    await mkdir(path.join(repo, '.git', 'refs', 'remotes', 'origin'), { recursive: true })
    await writeFile(path.join(repo, '.git', 'config'), config('git@github.com:octocat/intro.git'))
    await writeFile(path.join(repo, '.git', 'refs', 'remotes', 'origin', 'HEAD'), 'ref: refs/remotes/origin/trunk\n')
    expect(await readLinkedFolderGitRemoteBlock(repo)).toEqual({ owner: 'octocat', repo: 'intro', branch: 'trunk' })

    const plain = path.join(base, 'plain')
    await mkdir(plain)
    expect(await readLinkedFolderGitRemoteBlock(plain)).toBeNull()

    // A .git that is a file (a worktree) or a config that is a link is not followed.
    const worktree = path.join(base, 'worktree')
    await mkdir(worktree)
    await writeFile(path.join(worktree, '.git'), `gitdir: ${path.join(repo, '.git')}\n`)
    expect(await readLinkedFolderGitRemoteBlock(worktree)).toBeNull()
    const linked = path.join(base, 'linked')
    await mkdir(path.join(linked, '.git'), { recursive: true })
    await symlink(path.join(repo, '.git', 'config'), path.join(linked, '.git', 'config'))
    expect(await readLinkedFolderGitRemoteBlock(linked)).toBeNull()
  })
})

describe('the shared repo list', () => {
  const found = [{ owner: 'octocat', repo: 'intro', branch: 'main' }]

  it('adds what the desktop found, keeps what was typed, and drops a found repo whose folder was unlinked', () => {
    expect(githubReposWithFoundBlock([], found)).toEqual([{ owner: 'octocat', repo: 'intro', branch: 'main', auto: true }])
    expect(githubReposWithFoundBlock([{ owner: 'octocat', repo: 'intro', branch: 'main', auto: true }], found)).toBeNull()
    expect(githubReposWithFoundBlock([{ owner: 'Octocat', repo: 'Intro', branch: 'dev' }, { owner: 'me', repo: 'typed', branch: 'main' }], found))
      .toEqual([{ owner: 'octocat', repo: 'intro', branch: 'main', auto: true }, { owner: 'me', repo: 'typed', branch: 'main' }])
    expect(githubReposWithFoundBlock([{ owner: 'octocat', repo: 'intro', branch: 'main', auto: true }, { owner: 'me', repo: 'typed', branch: 'main' }], []))
      .toEqual([{ owner: 'me', repo: 'typed', branch: 'main' }])
  })

  it('trusts nothing in the vault copy but checked names', () => {
    expect(normalizeGithubSourceReposPreferenceBlock(undefined)).toBeNull()
    expect(normalizeGithubSourceReposPreferenceBlock([{ owner: 'a', repo: 'b', branch: 'main', auto: true, token: 'ghp_x' }, { owner: 'a/b', repo: 'c', branch: 'main' }, { owner: 'a', repo: '..', branch: 'main' }, { owner: 'a', repo: 'b', branch: '../x' }]))
      .toEqual([{ owner: 'a', repo: 'b', branch: 'main', auto: true }])
  })
})

describe('mergeLinkedFolderRowsBlock', () => {
  const disk = (name: string, available: boolean, kind: 'code' | 'papers' = 'code') => ({ id: `disk-${name}`, path: `/Volumes/x/${name}`, kind, available })
  const github = (name: string) => ({ id: `github~me~${name}`, path: `github.com/me/${name}`, kind: 'code' as const, available: true })

  it('reads the folder on disk first, and lets GitHub stand in only for one that cannot be reached or is not here', () => {
    expect(mergeLinkedFolderRowsBlock([disk('intro', true)], [github('intro')])).toEqual([disk('intro', true)])
    expect(mergeLinkedFolderRowsBlock([disk('intro', false), disk('papers', false, 'papers')], [github('intro')])).toEqual([disk('papers', false, 'papers'), github('intro')])
    expect(mergeLinkedFolderRowsBlock([disk('intro', true)], [github('other')])).toEqual([disk('intro', true), github('other')])
    expect(mergeLinkedFolderRowsBlock([disk('gone', false)], [])).toEqual([disk('gone', false)])
  })
})

describe('githubSourceDiskStoreBlock', () => {
  const sha = (n: number) => String(n).padStart(40, '0')

  it('keeps a file list and files, evicts the oldest past its size, and lets no name choose a path', async () => {
    const store = createGithubSourceDiskStoreBlock(path.join(base, 'cache'), 100)
    const row = { id: 'github~octocat~intro', branch: 'main', commitSha: sha(1), committedAt: 5, etag: '"e"', files: [['a.md', sha(2), 3] as [string, string, number]] }
    await store.putTree(row)
    expect(await store.getTree(row.id)).toEqual(row)
    expect(await store.listTrees()).toEqual([row])
    await store.putTree({ ...row, id: '../../escape' })
    await store.putBlob('../../escape', new Uint8Array([1]))
    expect(await store.getTree('../../escape')).toBeNull()
    expect(await store.getBlob('../../escape')).toBeNull()

    await store.putBlob(sha(2), new Uint8Array(60).fill(7))
    expect((await store.getBlob(sha(2)))?.byteLength).toBe(60)
    await new Promise(resolve => setTimeout(resolve, 20))
    await store.putBlob(sha(3), new Uint8Array(60).fill(8))
    expect(await store.getBlob(sha(2))).toBeNull()
    expect((await store.getBlob(sha(3)))?.byteLength).toBe(60)

    await store.deleteTree(row.id)
    expect(await store.listTrees()).toEqual([])
    await store.clear()
    expect(await store.getBlob(sha(3))).toBeNull()
  })
})
