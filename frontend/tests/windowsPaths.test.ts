import { afterEach, describe, expect, it, vi } from 'vitest'
import { ElectronVaultFS } from '@/services/lego_blocks/integrations/electronVaultFsBlock'
import { toVaultRelative } from '@/services/lego_blocks/integrations/vaultExternalChangeBlock'
import { isWindowsFolderBlock, withAppSlashesBlock } from '@/services/lego_blocks/units/windowsPathBlock'

// Main names files as its computer writes them. Inside the app a vault path has `/`, also on Windows.
afterEach(() => vi.unstubAllGlobals())

const mainLists = (...paths: string[]) => vi.stubGlobal('window', {
  electronAPI: { isElectron: true, walkVault: async () => paths.map(path => ({ path, size: 1, mtime: 1, ctime: 1 })) },
})

describe('a vault on Windows', () => {
  it('is known by its folder', () => {
    expect(['C:\\Notes', 'd:/Notes', 'C:', '\\\\server\\notes'].every(isWindowsFolderBlock)).toBe(true)
    expect(['/Users/r/Notes', '/C:/Notes', 'Notes', ''].some(isWindowsFolderBlock)).toBe(false)
  })

  it('has the notes of a walk with the app’s slashes', async () => {
    mainLists('journal\\2026\\day.md', 'top.md')
    const fs = new ElectronVaultFS('C:\\Users\\r\\Notes')
    expect((await fs.walkVault()).map(({ path }) => path)).toEqual(['journal/2026/day.md', 'top.md'])
    expect((await fs.walkFolder('journal')).map(({ path }) => path)).toEqual(['journal/2026/day.md', 'top.md'])
  })

  it('knows a changed file as its own', () => {
    for (const root of ['C:\\Users\\r\\Notes', 'C:\\Users\\r\\Notes\\', 'C:/Users/r/Notes']) {
      expect(toVaultRelative('C:\\Users\\r\\Notes\\journal\\day.md', root)).toBe('journal/day.md')
      expect(toVaultRelative('C:\\Users\\r\\Notes', root)).toBe('')
      expect(toVaultRelative('C:\\Users\\r\\Notes 2\\day.md', root)).toBeNull()
    }
  })
})

it('leaves a \\ in a name alone on a Mac', async () => {
  mainLists('odd\\name.md')
  expect((await new ElectronVaultFS('/Users/r/Notes').walkVault()).map(({ path }) => path)).toEqual(['odd\\name.md'])
  expect(toVaultRelative('/Users/r/Notes/odd\\name.md', '/Users/r/Notes')).toBe('odd\\name.md')
  expect(withAppSlashesBlock('a\\b', '/Users/r')).toBe('a\\b')
})
