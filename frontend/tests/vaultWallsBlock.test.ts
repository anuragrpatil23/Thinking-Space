import { execFileSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const electron = vi.hoisted(() => ({ openPath: vi.fn(async () => ''), showItemInFolder: vi.fn(), userData: '' }))
const electronModule = vi.hoisted(() => () => ({
  app: { getPath: () => electron.userData, getName: () => 'test' },
  shell: { openPath: electron.openPath, showItemInFolder: electron.showItemInFolder },
}))
vi.mock('electron', electronModule)
vi.mock('../electron/node_modules/electron/index.js', electronModule)

import { authorizeVaultRootBlock, makeVaultFolderBlock, resolveInsideVaultBlock, resolveVaultChangeBlock } from '../electron/src/lego_blocks/vaultPathGuardBlock'
import { runVaultGitBlock, vaultGitArgsBlock } from '../electron/src/lego_blocks/vaultGitBlock'
import { openVaultPathBlock } from '../electron/src/lego_blocks/openVaultPathBlock'
import { checkSourceConfigBlock } from '../electron/src/lego_blocks/sourceConfigBlock'
import { loadGitFileBirthsBlock } from '@/services/lego_blocks/units/gitFileBirthBlock'

// What a page may do to the vault, tried as a page that means harm would (docs/contracts/SECURITY.md).
let tmp = ''
let vault = ''
const put = (rel: string, text = 'x', mode?: number) => {
  const full = path.join(vault, rel)
  fs.mkdirSync(path.dirname(full), { recursive: true })
  fs.writeFileSync(full, text, { mode })
  return full
}
beforeAll(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ts-walls-')))
  electron.userData = path.join(tmp, 'user-data')
  vault = path.join(tmp, 'vault')
  fs.mkdirSync(path.join(tmp, 'vault-evil'), { recursive: true })
  put('notes/a.md')
  authorizeVaultRootBlock(vault)
})
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))

describe('a path from a page', () => {
  it('cannot leave the vault, and a root the person did not pick is refused', () => {
    for (const out of ['..', '../vault-evil/x', 'notes/../../x', '/etc/hosts', `${'a/'.repeat(5000)}${'../'.repeat(5001)}x`]) {
      expect(() => resolveInsideVaultBlock(vault, out), out.slice(0, 30)).toThrow('Path traversal')
      expect(() => resolveVaultChangeBlock(vault, out)).toThrow('Path traversal')
    }
    for (const root of ['/', tmp, `${vault}-evil`, `${vault}/..`, '', null, 7]) expect(() => resolveInsideVaultBlock(root as string, 'x')).toThrow()
    for (const wrong of [undefined, null, 7, {}, ['x']]) expect(() => resolveVaultChangeBlock(vault, wrong as string)).toThrow()
  })

  it('may be a file whose name only starts with dots', () => {
    expect(resolveInsideVaultBlock(vault, '..draft.md')).toBe(path.join(vault, '..draft.md'))
    expect(resolveVaultChangeBlock(vault, 'notes/new/deep.md')).toBe(path.join(vault, 'notes/new/deep.md'))
  })

  it('cannot change the vault folder itself', () => {
    for (const root of ['', '.', './', 'notes/..', vault]) expect(() => resolveVaultChangeBlock(vault, root)).toThrow('vault folder itself')
  })

  it('may ask for the vault folder to be there, as a save at its top does', async () => {
    for (const root of ['', '.']) await makeVaultFolderBlock(vault, root)
    await makeVaultFolderBlock(vault, 'new/deep')
    expect(fs.statSync(path.join(vault, 'new/deep')).isDirectory()).toBe(true)
    await expect(makeVaultFolderBlock(vault, '.git/hooks')).rejects.toThrow('another program runs')
    await expect(makeVaultFolderBlock(vault, '../x')).rejects.toThrow('Path traversal')
  })

  it('cannot change what git or Claude Code runs, in any spelling or through a link', () => {
    fs.mkdirSync(path.join(vault, '.git/hooks'), { recursive: true })
    fs.symlinkSync(path.join(vault, '.git'), path.join(vault, 'innocent'))
    for (const rel of ['.git', '.git/config', '.GIT/hooks/pre-commit', 'sub/.Git/config', '．git/config', 'innocent/hooks/pre-commit', '.mcp.json', '.claude', '.claude/settings.json', 'sub/.CLAUDE/settings.local.json']) {
      expect(() => resolveVaultChangeBlock(vault, rel), rel).toThrow('another program runs')
    }
    for (const rel of ['.gitignore', '.github/x.yml', '.claude/skills/a/SKILL.md', 'git/config', '.obsidian/app.json']) expect(resolveVaultChangeBlock(vault, rel)).toBe(path.join(vault, rel))
    fs.rmSync(path.join(vault, '.git'), { recursive: true }); fs.rmSync(path.join(vault, 'innocent'))
  })

  it('works in a vault that itself lies below such a folder', () => {
    const inner = path.join(tmp, '.claude', 'worktrees', 'v')
    fs.mkdirSync(inner, { recursive: true })
    authorizeVaultRootBlock(inner)
    expect(resolveVaultChangeBlock(inner, 'a.md')).toBe(path.join(inner, 'a.md'))
  })
})

describe('vault:git', () => {
  it('runs the app\'s own commands and no other, whatever option they carry', () => {
    for (const args of [
      [], ['clone', 'ext::sh -c id'], ['-c', 'core.fsmonitor=id', 'status'], ['status'], ['status', '--porcelain', '--x'],
      ['log', '--output=/tmp/x'], ['log', '--outpu=/tmp/x'], ['diff', '--no-index', '/etc/hosts', '/dev/null'], ['fetch', '--upload-pa=id', '.'],
      ['push', '--receive-pack=id'], ['push', 'https://evil.test/x'], ['remote', 'add', 'x', 'https://evil.test'], ['commit', '-F', '/etc/hosts'],
      ['commit', '-m', 'x', '--no-verify'], ['commit', '-m', ' '], ['add', '--pathspec-from-file=/etc/hosts'],
      ['log', '--diff-filter=A', '--name-only', '--format=%x01%ct', '--output=/tmp/x'], ['push\0'], 'push', null, [7], [['push']],
    ]) expect(() => vaultGitArgsBlock(args), JSON.stringify(args)).toThrow(/^vault:git/)
  })

  it('commits, and tells when a file was added, names in any alphabet', async () => {
    const repo = path.join(tmp, 'repo')
    fs.mkdirSync(repo)
    execFileSync('git', ['init', '-q'], { cwd: repo })
    execFileSync('git', ['config', 'user.email', 'a@b.test'], { cwd: repo }); execFileSync('git', ['config', 'user.name', 'A'], { cwd: repo }); execFileSync('git', ['config', 'commit.gpgsign', 'false'], { cwd: repo })
    fs.writeFileSync(path.join(repo, 'नोट.md'), 'x')
    expect(await runVaultGitBlock(repo, ['status', '--porcelain'])).toContain('नोट.md')
    await runVaultGitBlock(repo, ['add', '-A'])
    await runVaultGitBlock(repo, ['commit', '-m', '--amend'])
    vi.stubGlobal('window', { electronAPI: { git: runVaultGitBlock } })
    expect([...(await loadGitFileBirthsBlock(repo, ['*.md'])).keys()]).toEqual(['नोट.md'])
    vi.unstubAllGlobals()
  })

  it('does not take a vault with a bare repository\'s files for a repository', async () => {
    const bare = path.join(tmp, 'bare')
    execFileSync('git', ['init', '-q', '--bare', bare])
    await expect(runVaultGitBlock(bare, ['rev-parse', '--short', 'HEAD'])).rejects.toThrow(/bare repository/)
  })
})

describe('opening a vault file', () => {
  beforeEach(() => { electron.openPath.mockClear(); electron.showItemInFolder.mockClear() })

  it('opens documents and folders with their app', async () => {
    for (const full of [put('a.pdf'), put('b.py'), put('run.sh'), path.join(vault, 'notes')]) {
      await openVaultPathBlock(full)
      expect(electron.openPath).toHaveBeenLastCalledWith(full)
    }
    await openVaultPathBlock(path.join(vault, 'notes'), true)
    expect(electron.openPath).toHaveBeenCalledTimes(5)
    expect(electron.showItemInFolder).not.toHaveBeenCalled()
  })

  it('only shows what would run, also through a link, and also when asked to reveal', async () => {
    fs.mkdirSync(path.join(vault, 'Evil.APP'))
    fs.symlinkSync(path.join(vault, 'Evil.APP'), path.join(vault, 'folder'))
    const runs = [path.join(vault, 'Evil.APP'), put('x.command'), put('x.terminal'), put('x.fileloc'), put('go.sh', 'x', 0o755), put('tool', 'x', 0o755)]
    for (const full of runs) { await openVaultPathBlock(full); expect(electron.showItemInFolder).toHaveBeenLastCalledWith(full) }
    await openVaultPathBlock(path.join(vault, 'folder'), true)
    expect(electron.showItemInFolder).toHaveBeenLastCalledWith(path.join(vault, 'Evil.APP'))
    expect(electron.openPath).not.toHaveBeenCalled()
  })
})

describe('the folder the app builds from', () => {
  it('is the one in use or the one just picked, never one a page names', () => {
    expect(checkSourceConfigBlock({ mode: 'live-source', sourcePath: '/code/app/', vitePort: 5173 }, ['/code/app', null])).toEqual({ mode: 'live-source', sourcePath: '/code/app', vitePort: 5173 })
    for (const sourcePath of [vault, '/', 7, {}]) expect(() => checkSourceConfigBlock({ sourcePath }, ['/code/app', null])).toThrow('folder picker')
    expect(checkSourceConfigBlock({ mode: 'root', vitePort: '1; id', other: 1 }, [null])).toEqual({})
    expect(checkSourceConfigBlock(null, [null])).toEqual({})
    expect(checkSourceConfigBlock({ sourcePath: null }, [null])).toEqual({ sourcePath: null })
  })
})
