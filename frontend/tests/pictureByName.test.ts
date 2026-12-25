import { beforeEach, describe, expect, it, vi } from 'vitest'

// ![[harbour.png]] finds the picture wherever it lies, as Obsidian does: from the list of files the app keeps, never a walk.
const vault = vi.hoisted(() => ({ files: [] as string[], listed: null as string[] | null, reads: 0, written: [] as (() => void)[] }))

vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({
  getVaultFS: () => ({
    exists: async (path: string) => vault.files.includes(path),
    walkVault: () => { throw new Error('a picture is never looked for by walking the vault') },
  }),
}))
vi.mock('@/services/lego_blocks/integrations/dbBlock', async (original) => ({
  ...await original<typeof import('@/services/lego_blocks/integrations/dbBlock')>(),
  getVaultAssetIndexPaths: async () => {
    vault.reads += 1
    return vault.listed ?? vault.files
  },
  onCacheTablesWrittenBlock: (_tables: string[], listener: () => void) => { vault.written.push(listener); return () => undefined },
}))

import { resolveMarkdownLinkFileOrch, resolveWikilinkAssetTargetOrch } from '@/services/orchestrators/obsidianLinkOrch'

const find = (target: string, currentPath = 'Areas/Garden/Seeds.md') => resolveWikilinkAssetTargetOrch({ currentPath, target })
const holds = (files: string[], listed: string[] | null = null) => {
  Object.assign(vault, { files, listed, reads: 0 })
  vault.written.forEach(tell => tell())
}

describe('a picture named only by its file name', () => {
  beforeEach(() => holds([]))

  it('is found in another folder, however its name is capitalised', async () => {
    holds(['Pictures/Harbour.png'])
    expect(await find('harbour.png')).toBe('Pictures/Harbour.png')
  })

  it('is found for a drawing named without its ending', async () => {
    holds(['Pictures/Harbour.excalidraw', 'Pictures/Harbour.png'])
    expect(await find('harbour')).toBe('Pictures/Harbour.excalidraw')
  })

  it('is the one nearest to the note when there are several', async () => {
    holds(['Archive/harbour.png', 'Areas/Garden/Pictures/harbour.png', 'Areas/Tides/harbour.png'])
    expect(await find('harbour.png')).toBe('Areas/Garden/Pictures/harbour.png')
    expect(await find('harbour.png', 'Areas/Tides/Gauge.md')).toBe('Areas/Tides/harbour.png')
  })

  it('beside the note or named with its folder, needs no list', async () => {
    holds(['Areas/Garden/harbour.png', 'Pictures/harbour.png'])
    expect(await find('harbour.png')).toBe('Areas/Garden/harbour.png')
    expect(await find('Pictures/harbour.png')).toBe('Pictures/harbour.png')
    expect(vault.reads).toBe(0)
  })

  it('reads the list once for many pictures, and again after it changed', async () => {
    holds(['Pictures/a.png', 'Pictures/b.png'])
    await Promise.all([find('a.png'), find('b.png'), find('none.png')])
    expect(vault.reads).toBe(1)
    holds(['Pictures/a.png', 'Pictures/new.png'])
    expect(await find('new.png')).toBe('Pictures/new.png')
  })

  it('that is on the list but gone from the vault is not found', async () => {
    holds([], ['Pictures/harbour.png'])
    expect(await find('harbour.png')).toBeNull()
  })

  it('a path that says where the picture is, is not guessed at elsewhere', async () => {
    holds(['Pictures/harbour.png'])
    expect(await find('../harbour.png')).toBeNull()
    expect(await find('Old/harbour.png')).toBeNull()
  })

  it('of a plain markdown link keeps a # in its name, and is found by name too', async () => {
    holds(['Areas/Garden/Plan #2.png', 'Pictures/harbour.png'])
    const link = (path: string) => resolveMarkdownLinkFileOrch({ currentPath: 'Areas/Garden/Seeds.md', path })
    expect(await link('Plan #2.png')).toBe('Areas/Garden/Plan #2.png')
    expect(await link('harbour.png')).toBe('Pictures/harbour.png')
    // The disk finds both spellings; the file goes by the one it has
    holds(['Areas/Garden/Cafe\u0301.png', 'Areas/Garden/Caf\u00e9.png'], ['Areas/Garden/Cafe\u0301.png'])
    expect(await link('Caf\u00e9.png')).toBe('Areas/Garden/Cafe\u0301.png')
  })
})
