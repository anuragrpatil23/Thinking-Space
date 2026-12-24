import { beforeEach, describe, expect, it } from 'vitest'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import {
  checkTabDataFoldersBlock,
  insideTabDataFoldersBlock,
  registerTabDataFoldersBlock,
  resetTabDataFoldersBlock,
  unindexedTabDataFoldersBlock,
} from '@/services/lego_blocks/units/tabDataFoldersBlock'
import { loadTabFolderGrantsOrch, changeTabFolderGrantsOrch, ensureTabFolderGrantsOrch, tabFolderGrantsOrch, tabFolderGrantsProblemOrch } from '@/services/orchestrators/tabFolderGrantsOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const TAB = 'my-money'
let vault: ReturnType<typeof createMemoryVaultFsBlock>

beforeEach(() => {
  resetVaultFSInstance()
  resetTabDataFoldersBlock()
  vault = createMemoryVaultFsBlock()
  setVaultFSInstance(vault.fs)
  registerTabDataFoldersBlock(TAB, [{ path: 'Money' }])
})

describe('folders the person gives a tab in Settings', () => {
  it('a given folder is one the tab may use, on top of its own and the ones it names', async () => {
    expect(insideTabDataFoldersBlock(TAB, 'Statements/2026/a.pdf')).toBeNull()
    await changeTabFolderGrantsOrch(TAB, () => [{ path: 'Statements/2026', indexed: false }])
    expect(insideTabDataFoldersBlock(TAB, 'Statements/2026/a.pdf')).toBe('Statements/2026/a.pdf')
    expect(insideTabDataFoldersBlock(TAB, 'Money/x.csv')).toBe('Money/x.csv')
    expect(unindexedTabDataFoldersBlock()).toContain('Statements/2026')
  })

  it('is kept in the vault, so a fresh start (another device) has it', async () => {
    await changeTabFolderGrantsOrch(TAB, () => [{ path: 'Statements/2026' }])
    resetTabDataFoldersBlock()
    expect(insideTabDataFoldersBlock(TAB, 'Statements/2026/a.pdf')).toBeNull()
    await loadTabFolderGrantsOrch()
    expect(tabFolderGrantsOrch(TAB)).toEqual([{ path: 'Statements/2026', indexed: true }])
    expect(insideTabDataFoldersBlock(TAB, 'Statements/2026/a.pdf')).toBe('Statements/2026/a.pdf')
  })

  it('no tab can reach where the grants are kept, or be given the tabs\' own area', async () => {
    await changeTabFolderGrantsOrch(TAB, () => [{ path: 'Statements' }])
    expect(insideTabDataFoldersBlock(TAB, 'personal-tabs/_granted/my-money.json')).toBeNull()
    expect(checkTabDataFoldersBlock([{ path: 'personal-tabs' }])).toMatch(/personal-tabs/)
    expect(checkTabDataFoldersBlock([{ path: 'personal-tabs/_granted' }])).toMatch(/personal-tabs/)
    await expect(changeTabFolderGrantsOrch(TAB, () => [{ path: 'personal-tabs/other-tab' }])).rejects.toThrow(/personal-tabs/)
    await expect(changeTabFolderGrantsOrch(TAB, () => [{ path: '../outside' }])).rejects.toThrow(/inside the vault/)
  })

  it('a grants file that cannot be read gives nothing, says why, and is not rewritten', async () => {
    await vault.fs.mkdir('personal-tabs/_granted')
    await vault.fs.write('personal-tabs/_granted/my-money.json', '{ not json')
    await loadTabFolderGrantsOrch()
    expect(tabFolderGrantsOrch(TAB)).toEqual([])
    expect(tabFolderGrantsProblemOrch(TAB)).toBeTruthy()
    expect(await vault.fs.read('personal-tabs/_granted/my-money.json')).toBe('{ not json')
  })

  it('a folder given in one window stays when another is given in a second one that had not seen it', async () => {
    await changeTabFolderGrantsOrch(TAB, () => [{ path: 'Statements' }])
    resetTabDataFoldersBlock()
    await changeTabFolderGrantsOrch(TAB, now => [...now, { path: 'Letters' }])
    expect(tabFolderGrantsOrch(TAB).map(({ path }) => path)).toEqual(['Statements', 'Letters'])
  })

  it('a folder that cannot be read for a moment takes nothing from a tab, and is asked again', async () => {
    await changeTabFolderGrantsOrch(TAB, () => [{ path: 'Statements' }])
    resetTabDataFoldersBlock()
    const { list } = vault.fs
    vault.fs.list = async () => { throw new Error('Operation timed out') }
    await ensureTabFolderGrantsOrch()
    vault.fs.list = list
    await ensureTabFolderGrantsOrch()
    expect(tabFolderGrantsOrch(TAB).map(({ path }) => path)).toEqual(['Statements'])
  })
})
