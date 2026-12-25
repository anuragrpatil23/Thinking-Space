import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { registerTabDataFoldersBlock, resetTabDataFoldersBlock } from '@/services/lego_blocks/units/tabDataFoldersBlock'
import { openTabFileOrch } from '@/services/orchestrators/tabFileOpenOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const open = vi.hoisted(() => vi.fn(async (_path: string) => 'app' as const))
vi.mock('@/services/orchestrators/fileSystemOrch', () => ({ openVaultPathWithDefaultAppOrch: open }))

const TAB = 'my-money'

beforeEach(async () => {
  open.mockClear()
  resetVaultFSInstance()
  resetTabDataFoldersBlock()
  const vault = createMemoryVaultFsBlock()
  setVaultFSInstance(vault.fs)
  registerTabDataFoldersBlock(TAB, [{ path: 'Money' }])
  for (const path of ['Money/Plan 2026.XLSX', 'Money/run.command', 'Money/macros.xlsm', 'Money/noending', 'journal/a.md']) await vault.fs.write(path, 'x')
})

describe('openTabFileOrch', () => {
  it('hands a document in the tab\'s folders to its program', async () => {
    await openTabFileOrch(TAB, 'Money/Plan 2026.XLSX')
    expect(open.mock.calls).toEqual([['Money/Plan 2026.XLSX']])
  })

  it('opens nothing else: another folder, what runs, a file that is gone', async () => {
    await expect(openTabFileOrch(TAB, 'journal/a.md')).rejects.toThrow(/not in one of this tab/)
    await expect(openTabFileOrch(TAB, 'Money/../journal/a.md')).rejects.toThrow(/not in one of this tab/)
    for (const name of ['run.command', 'macros.xlsm', 'noending']) await expect(openTabFileOrch(TAB, `Money/${name}`)).rejects.toThrow(/not a document/)
    await expect(openTabFileOrch(TAB, 'Money/gone.pdf')).rejects.toThrow(/no longer there/)
    expect(open).not.toHaveBeenCalled()
  })

  it('passes on why it was not opened', async () => {
    open.mockRejectedValueOnce(new Error('No program for it'))
    await expect(openTabFileOrch(TAB, 'Money/Plan 2026.XLSX')).rejects.toThrow('No program for it')
  })
})
