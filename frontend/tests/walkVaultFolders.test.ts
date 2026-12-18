import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { walkVaultBlock } from '../electron/src/lego_blocks/vaultWalkBlock'
import { walkVaultFoldersBlock } from '@/services/lego_blocks/integrations/walkVaultFoldersBlock'
import { DEFAULT_VAULT_SESSION_PREFIXES } from '@/services/lego_blocks/units/aiActivitySourcesBlock'
import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'

// A real folder on disk, walked by the main process's own walk, both ways
const root = mkdtempSync(join(tmpdir(), 'walk-folders-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))
const put = (path: string) => { mkdirSync(join(root, path, '..'), { recursive: true }); writeFileSync(join(root, path), 'x') }
for (const path of [
  'ai-activity/raw-sessions/claude-code/2026/01/a.md', 'ai-activity/raw-sessions/claude-code/b.md',
  'ai-activity/raw-sessions/codex/deep/er/c.md', 'ai-activity/raw-sessions/codex/c.txt',
  'ai-activity/raw-sessions/claude-code/.hidden/d.md', 'ai-activity/raw-sessions/claude-code/node_modules/e.md',
  'ai-activity/raw-sessions/claude-code-old/f.md', 'ai-activity/raw-sessions/grok.md', 'ai-activity/raw-sessions/chatgptx/g.md',
  'notes/ai-activity/raw-sessions/claude-code/h.md', 'ai-activity/chains/i.md', 'j.md', 'work/ai/k.md', 'work/ai-old/l.md',
]) put(path)

const fs = (withFolders: boolean) => ({
  walkVault: (extensions = ['.md']) => walkVaultBlock(root, extensions),
  ...(withFolders ? { walkFolder: (folder: string, extensions = ['.md']) => walkVaultBlock(root, extensions, folder) } : {}),
}) as unknown as VaultFS
const old = async (prefixes: string[]) => (await walkVaultBlock(root, ['.md'])).filter(e => prefixes.some(p => e.path.startsWith(p)))
const paths = (list: { path: string }[]) => list.map(e => e.path).sort()

describe('walking only the session folders', () => {
  it.each([
    ['the default session folders', [...DEFAULT_VAULT_SESSION_PREFIXES]],
    ['folders that do not exist', ['nothing/here/', 'ai-activity/raw-sessions/none/']],
    ['one inside another', ['ai-activity/raw-sessions/', 'ai-activity/raw-sessions/codex/deep/']],
    ['a prefix that is not a whole folder name', ['work/ai', 'ai-activity/raw-sessions/claude-code']],
    ['a prefix at the vault root', ['j']],
    ['a folder of dots and excluded names', ['ai-activity/raw-sessions/claude-code/.hidden/', 'ai-activity/raw-sessions/claude-code/node_modules/']],
    ['none', []],
  ])('lists the same files as the whole walk: %s', async (_name, prefixes) => {
    const expected = paths(await old(prefixes))
    expect(paths(await walkVaultFoldersBlock(fs(true), prefixes))).toEqual(expected)
    expect(paths(await walkVaultFoldersBlock(fs(false), prefixes))).toEqual(expected)
  })

  it('takes each file once, with its size and times', async () => {
    const both = await walkVaultFoldersBlock(fs(true), ['ai-activity/raw-sessions/', 'ai-activity/raw-sessions/codex/'])
    expect(new Set(both.map(e => e.path)).size).toBe(both.length)
    expect(both.every(e => e.size === 1 && e.mtime > 0)).toBe(true)
  })

  it('refuses a folder outside the vault', async () => {
    await expect(walkVaultBlock(root, ['.md'], '../')).rejects.toThrow(/traversal/)
    await expect(walkVaultBlock(root, ['.md'], '/etc')).rejects.toThrow(/traversal/)
  })
})
