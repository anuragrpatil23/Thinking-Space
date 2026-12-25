import { createHash } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import {
  checkTabDataFoldersBlock,
  insideTabDataFoldersBlock,
  registerTabDataFoldersBlock,
  resetTabDataFoldersBlock,
  unindexedTabDataFoldersBlock,
} from '@/services/lego_blocks/units/tabDataFoldersBlock'
import { getStoredSyncExcludedPathPrefixes, getSyncExcludedPathPrefixes, isPathSyncExcluded } from '@/services/lego_blocks/units/vaultSyncExclusionsBlock'
import { collectPersonalTabsBlock } from '@/components/lego_blocks/units/personalTabManifestBlock'
import { hashTabFileOrch, listTabFilesOrch, listTabFoldersOrch, moveTabFileOrch, readTabPictureOrch } from '@/services/orchestrators/tabFilesOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const TAB = 'my-money'
let vault: ReturnType<typeof createMemoryVaultFsBlock>

const pdfLike = (size: number): Uint8Array => {
  const bytes = new Uint8Array(size)
  for (let i = 0; i < size; i += 1) bytes[i] = (i * 31 + 7) % 256
  return bytes
}
const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex')

beforeEach(() => {
  resetVaultFSInstance()
  resetTabDataFoldersBlock()
  vault = createMemoryVaultFsBlock()
  setVaultFSInstance(vault.fs)
  registerTabDataFoldersBlock(TAB, [{ path: 'Money', indexed: false }, { path: 'Shared/receipts' }])
})

describe('listTabFoldersOrch', () => {
  it('names the folders in a folder, in order, without files, hidden ones or what lies deeper', async () => {
    for (const path of ['Money/days/261112/a.pdf', 'Money/days/261110/deep/b.pdf', 'Money/days/.trash/c.pdf', 'Money/days/note.md']) await vault.fs.write(path, 'x')
    expect(await listTabFoldersOrch(TAB, 'Money/days')).toEqual(['261110', '261112'])
    expect(await listTabFoldersOrch(TAB, 'Money/none')).toEqual([])
    await expect(listTabFoldersOrch(TAB, 'journal')).rejects.toThrow(/not in one of this tab/)
  })
})

describe('a tab\'s data folders', () => {
  it('lets a tab use its own folder and the ones it declared, and nothing else', () => {
    expect(insideTabDataFoldersBlock(TAB, 'personal-tabs/my-money/x.csv')).toBe('personal-tabs/my-money/x.csv')
    expect(insideTabDataFoldersBlock(TAB, 'Money/inbox/a.pdf')).toBe('Money/inbox/a.pdf')
    expect(insideTabDataFoldersBlock(TAB, 'Shared/receipts')).toBe('Shared/receipts')
    expect(insideTabDataFoldersBlock(TAB, 'Moneybags/a.pdf')).toBeNull()
    expect(insideTabDataFoldersBlock(TAB, 'Money/../journal/a.md')).toBeNull()
    expect(insideTabDataFoldersBlock(TAB, '/Money/a.pdf')).toBeNull()
    expect(insideTabDataFoldersBlock(TAB, 'Money\\a.pdf')).toBeNull()
    expect(insideTabDataFoldersBlock(TAB, 'C:/Money/a.pdf')).toBeNull()
    expect(insideTabDataFoldersBlock('other-tab', 'Money/a.pdf')).toBeNull()
  })

  it('keeps unindexed folders out of the index, but not out of git', () => {
    expect(unindexedTabDataFoldersBlock()).toEqual(['Money'])
    expect(getSyncExcludedPathPrefixes()).toContain('Money')
    expect(getStoredSyncExcludedPathPrefixes()).not.toContain('Money')
    expect(isPathSyncExcluded('Money/documents/a.pdf')).toBe(true)
    expect(isPathSyncExcluded('Shared/receipts/a.jpg')).toBe(false)
  })

  it('refuses a manifest whose data folders are not inside the vault', () => {
    expect(checkTabDataFoldersBlock(undefined)).toBeNull()
    expect(checkTabDataFoldersBlock([{ path: 'Money', indexed: false }])).toBeNull()
    expect(checkTabDataFoldersBlock('Money')).toMatch(/must be a list/)
    expect(checkTabDataFoldersBlock([{ path: '../Money' }])).toMatch(/inside the vault/)
    expect(checkTabDataFoldersBlock([{ path: 'Money', indexed: 'no' }])).toMatch(/true or false/)
    const icon = () => null
    const load = async () => ({ default: icon })
    const { tabs, problems } = collectPersonalTabsBlock({
      'x/good/tab.tsx': { default: { id: 'good', label: 'Good', icon, load, dataFolders: [{ path: 'Money' }] } },
      'x/bad/tab.tsx': { default: { id: 'bad', label: 'Bad', icon, load, dataFolders: [{ path: '/etc' }] } },
    })
    expect(tabs.map(tab => tab.id)).toEqual(['good'])
    expect(problems[0].reason).toMatch(/inside the vault/)
  })
})

describe('tab files', () => {
  it('lists every file in a folder, any kind, by name', async () => {
    await vault.fs.writeBytes('Money/inbox/b.pdf', pdfLike(100))
    await vault.fs.write('Money/inbox/a.csv', 'x,y\n')
    await vault.fs.write('Money/inbox/sub/c.pdf', '')
    const files = await listTabFilesOrch(TAB, 'Money/inbox')
    expect(files.map(file => [file.path, file.size])).toEqual([['Money/inbox/a.csv', 4], ['Money/inbox/b.pdf', 100]])
    expect(files[0].modified).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    expect(await listTabFilesOrch(TAB, 'Money/absent')).toEqual([])
    await expect(listTabFilesOrch(TAB, 'journal')).rejects.toThrow(/not in one of this tab's folders/)
  })

  it('gives the SHA-256 that sha256sum gives', async () => {
    const bytes = pdfLike(5000)
    await vault.fs.writeBytes('Money/a.pdf', bytes)
    expect(await hashTabFileOrch(TAB, 'Money/a.pdf')).toBe(sha(bytes))
  })

  it('gives a picture in the tab\'s folders with its kind, and none from elsewhere', async () => {
    await vault.fs.writeBytes('Money/photo.jpg', pdfLike(300))
    await vault.fs.writeBytes('journal/photo.jpg', pdfLike(300))
    const picture = await readTabPictureOrch(TAB, 'Money/photo.jpg')
    expect([picture.type, picture.size]).toEqual(['image/jpeg', 300])
    await expect(readTabPictureOrch(TAB, 'journal/photo.jpg')).rejects.toThrow(/not in one of this tab's folders/)
  })

  it('moves a 10 MB file unchanged, creating the folders it needs', async () => {
    const bytes = pdfLike(10 * 1024 * 1024)
    await vault.fs.writeBytes('Money/inbox/note.pdf', bytes)
    await moveTabFileOrch(TAB, 'Money/inbox/note.pdf', 'Money/documents/finvasia/FY2026/note.pdf')
    expect(await vault.fs.exists('Money/inbox/note.pdf')).toBe(false)
    expect(sha(vault.binary.get('Money/documents/finvasia/FY2026/note.pdf')!)).toBe(sha(bytes))
  })

  it('never overwrites: a move onto another file leaves both as they were', async () => {
    await vault.fs.writeBytes('Money/inbox/a.pdf', pdfLike(10))
    await vault.fs.writeBytes('Money/documents/a.pdf', pdfLike(11))
    await expect(moveTabFileOrch(TAB, 'Money/inbox/a.pdf', 'Money/documents/a.pdf')).rejects.toThrow(/already exists/)
    expect(vault.binary.get('Money/inbox/a.pdf')!.length).toBe(10)
    expect(vault.binary.get('Money/documents/a.pdf')!.length).toBe(11)
  })

  it('keeps the original when the copy cannot be written, and finishes on a second run', async () => {
    await vault.fs.writeBytes('Money/inbox/a.pdf', pdfLike(50))
    const write = vi.spyOn(vault.fs, 'writeBytes').mockRejectedValueOnce(new Error('disk full'))
    await expect(moveTabFileOrch(TAB, 'Money/inbox/a.pdf', 'Money/kept/a.pdf')).rejects.toThrow('disk full')
    expect(await vault.fs.exists('Money/inbox/a.pdf')).toBe(true)
    write.mockRestore()

    // Stopped after the copy, before the original was removed.
    const remove = vi.spyOn(vault.fs, 'delete').mockRejectedValueOnce(new Error('app closed'))
    await expect(moveTabFileOrch(TAB, 'Money/inbox/a.pdf', 'Money/kept/a.pdf')).rejects.toThrow('app closed')
    expect(await vault.fs.exists('Money/inbox/a.pdf')).toBe(true)
    remove.mockRestore()

    await moveTabFileOrch(TAB, 'Money/inbox/a.pdf', 'Money/kept/a.pdf')
    expect(await vault.fs.exists('Money/inbox/a.pdf')).toBe(false)
    expect(vault.binary.get('Money/kept/a.pdf')!.length).toBe(50)
  })

  it('says so when the original could not be removed', async () => {
    await vault.fs.writeBytes('Money/inbox/a.pdf', pdfLike(5))
    vi.spyOn(vault.fs, 'delete').mockResolvedValueOnce(undefined)
    await expect(moveTabFileOrch(TAB, 'Money/inbox/a.pdf', 'Money/kept/a.pdf')).rejects.toThrow(/could not be removed/)
  })

  it('refuses paths outside the tab\'s folders', async () => {
    await vault.fs.writeBytes('Money/a.pdf', pdfLike(5))
    await expect(moveTabFileOrch(TAB, 'Money/a.pdf', 'journal/a.pdf')).rejects.toThrow(/not in one of this tab's folders/)
    await expect(hashTabFileOrch(TAB, 'journal/a.md')).rejects.toThrow(/not in one of this tab's folders/)
  })
})

describe('saving dropped files', () => {
  it('saves them unchanged, never over another file, and says what happened to each', async () => {
    const { saveTabFilesOrch } = await import('@/services/orchestrators/tabFilesOrch')
    await vault.fs.writeBytes('Money/inbox/note.pdf', pdfLike(10))
    const saved = await saveTabFilesOrch(TAB, 'Money/inbox', [
      { name: 'note.pdf', bytes: pdfLike(10) },
      { name: 'note.pdf', bytes: pdfLike(12) },
      { name: '../../escape.pdf', bytes: pdfLike(3) },
      { name: 'statement.xlsx', bytes: pdfLike(20) },
    ])
    expect(saved.map(file => [file.path, file.outcome])).toEqual([
      ['Money/inbox/note.pdf', 'already-there'],
      ['Money/inbox/note (2).pdf', 'renamed'],
      ['Money/inbox/escape.pdf', 'saved'],
      ['Money/inbox/statement.xlsx', 'saved'],
    ])
    expect(vault.binary.get('Money/inbox/note.pdf')!.length).toBe(10)
    expect(sha(vault.binary.get('Money/inbox/note (2).pdf')!)).toBe(sha(pdfLike(12)))
    await expect(saveTabFilesOrch(TAB, 'journal', [])).rejects.toThrow(/not in one of this tab's folders/)
  })
})
