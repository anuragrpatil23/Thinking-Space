import { describe, expect, it } from 'vitest'
import {
  describeGithubTreePathBlock,
  githubFolderIdBlock,
  githubFolderPathBlock,
  githubTreeFilesBlock,
  githubTreeIndexBlock,
  parseGithubFolderIdBlock,
  parseGithubRepoBlock,
} from '../src/services/lego_blocks/units/githubRepoTreeBlock'
import { linkedDocumentPathBlock, parseLinkedDocumentPathBlock } from '../src/services/lego_blocks/units/linkedDocumentPathBlock'

const sha = (n: number) => String(n).padStart(40, '0')
const blob = (path: string, n: number, size = 10, mode = '100644') => ({ path, mode, type: 'blob', sha: sha(n), size })

describe('githubRepoTreeBlock', () => {
  it('reads owner/name and github links, and nothing else', () => {
    expect(parseGithubRepoBlock(' octo-cat/hello.world ')).toEqual({ owner: 'octo-cat', repo: 'hello.world' })
    expect(parseGithubRepoBlock('https://github.com/octocat/hello/')).toEqual({ owner: 'octocat', repo: 'hello' })
    expect(parseGithubRepoBlock('github.com/octocat/hello.git')).toEqual({ owner: 'octocat', repo: 'hello' })
    for (const bad of ['hello', 'a/b/c', 'a/..', '-a/b', 'a b/c', 'a/b?x=1', 'a/b#c', 'https://evil.example/a/b', '../a/b', 'a~b/c']) {
      expect(parseGithubRepoBlock(bad), bad).toBeNull()
    }
  })

  it('gives a repo an id that fits a linked path and a path that ends in its name', () => {
    const repo = { owner: 'octocat', repo: 'intro.spection' }
    const id = githubFolderIdBlock(repo)
    expect(id).not.toContain('/')
    expect(parseGithubFolderIdBlock(id)).toEqual(repo)
    expect(parseLinkedDocumentPathBlock(linkedDocumentPathBlock(id, 'experiments/01/README.md', 'code'))).toEqual({ folderId: id, relPath: 'experiments/01/README.md', kind: 'code' })
    expect(githubFolderPathBlock(repo).split('/').pop()).toBe('intro.spection')
    expect(parseGithubFolderIdBlock('6e42705c-9c16-44fb-a488-c0c42050ed7c')).toBeNull()
    expect(parseGithubFolderIdBlock('github~a')).toBeNull()
  })

  it('keeps only ordinary files from the listing', () => {
    const files = githubTreeFilesBlock([
      blob('a.md', 1),
      blob('run.sh', 2, 5, '100755'),
      blob('link', 3, 5, '120000'),
      { path: 'sub', mode: '160000', type: 'commit', sha: sha(4) },
      { path: 'dir', mode: '040000', type: 'tree', sha: sha(5) },
      { path: 'bad-sha.md', mode: '100644', type: 'blob', sha: 'zz', size: 1 },
      { path: 'no-size.md', mode: '100644', type: 'blob', sha: sha(6) },
      null,
    ])
    expect(files.map(file => file[0])).toEqual(['a.md', 'run.sh'])
    expect(githubTreeFilesBlock('nope')).toEqual([])
  })

  it('describes folders and files the way the desktop describes a folder on disk', () => {
    const index = githubTreeIndexBlock(githubTreeFilesBlock([
      blob('README.md', 1, 100),
      blob('.gitignore', 2),
      blob('experiments/01-a/README.md', 3, 30),
      blob('experiments/01-a/runs/r1/run.json', 4, 40),
      blob('experiments/01-a/runs/r1/secrets.json', 5),
      blob('experiments/01-a/__pycache__/x.pyc', 6),
      blob('experiments/01-a/.hidden/x.md', 7),
      blob('experiments/01-a/b.md', 8),
    ]))
    expect(describeGithubTreePathBlock(index, '')).toEqual({ type: 'folder', folders: ['experiments'], files: [{ name: 'README.md', size: 100 }] })
    expect(describeGithubTreePathBlock(index, 'experiments/01-a/')).toEqual({
      type: 'folder',
      folders: ['runs'],
      files: [{ name: 'b.md', size: 10 }, { name: 'README.md', size: 30 }].sort((a, b) => a.name.localeCompare(b.name)),
    })
    expect(describeGithubTreePathBlock(index, 'experiments/01-a/runs/r1')).toEqual({ type: 'folder', folders: [], files: [{ name: 'run.json', size: 40 }] })
    expect(describeGithubTreePathBlock(index, 'experiments/01-a/runs/r1/run.json')).toEqual({ type: 'file', size: 40, sha: sha(4) })
    expect(() => describeGithubTreePathBlock(index, 'experiments/01-a/runs/r1/secrets.json')).toThrow('not available')
    expect(() => describeGithubTreePathBlock(index, 'experiments/01-a/.hidden/x.md')).toThrow('not available')
    expect(() => describeGithubTreePathBlock(index, '../other')).toThrow()
    expect(() => describeGithubTreePathBlock(index, 'experiments/nope')).toThrow('not in the folder any more')
  })
})
