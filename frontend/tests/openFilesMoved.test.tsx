// @vitest-environment jsdom
// A file that is open with something typed in it, and renamed, moved or duplicated from outside its page:
// a row of the file list, or another tab. docs/contracts/DURABILITY.md.
import 'fake-indexeddb/auto'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { holdOpenFileBlock, onFileMovedBlock } from '@/services/lego_blocks/units/openFilesBlock'
import { duplicateFileOrch, moveVaultPathOrch, renameVaultPathOrch } from '@/services/orchestrators/fileSystemOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

// The grid is not under test: one button that changes the first cell.
vi.mock('react-datasheet-grid', async (original) => ({
  ...await original<object>(),
  DataSheetGrid: ({ value, onChange }: { value: Array<Record<string, unknown>>; onChange: (rows: unknown[], ops: unknown[]) => void }) => (
    <button onClick={() => {
      const key = Object.keys(value[0]).find(name => value[0][name] === 'old')!
      onChange([{ ...value[0], [key]: 'typed' }, ...value.slice(1)], [{ type: 'UPDATE', fromRowIndex: 0, toRowIndex: 1 }])
    }}>type in the grid</button>
  ),
}))
vi.mock('@/services/orchestrators/vaultSyncOrch', async (original) => ({ ...await original<object>(), syncSingleFile: async () => true }))

const { default: TableDocumentBlock } = await import('@/components/lego_blocks/integrations/TableDocumentBlock')
const PATH = 'tables/a.csv'
let vault: ReturnType<typeof createMemoryVaultFsBlock>
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 50)) })

async function openAndType() {
  const view = render(<TableDocumentBlock path={PATH} initialMode="edit" />)
  await waitFor(() => screen.getByText('type in the grid'))
  await settle()
  act(() => { fireEvent.click(screen.getByText('type in the grid')) })
  return view
}

beforeEach(() => {
  localStorage.clear()
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver
  resetVaultFSInstance()
  vault = createMemoryVaultFsBlock({ [PATH]: 'old,b\n', 'done/z.md': 'z' })
  vault.fs.rename = async (from, to) => {
    for (const [path, text] of [...vault.files]) {
      if (path !== from && !path.startsWith(`${from}/`)) continue
      vault.files.delete(path)
      vault.files.set(to + path.slice(from.length), text)
    }
  }
  vault.fs.copy = async (from, to) => { vault.files.set(to, vault.files.get(from)!) }
  const { list } = vault.fs
  // The top folder, which the made-up vault does not list
  vault.fs.list = async (folder) => (folder === '' ? { files: [], folders: ['tables', 'done'] } : list(folder))
  setVaultFSInstance(vault.fs)
})
afterEach(() => { cleanup(); resetVaultFSInstance() })

it.each([
  ['a rename', () => renameVaultPathOrch(PATH, 'b.csv'), 'tables/b.csv'],
  ['a move', () => moveVaultPathOrch(PATH, 'done'), 'done/a.csv'],
  ['a rename of its folder', () => renameVaultPathOrch('tables', 'sheets'), 'sheets/a.csv'],
])('%s takes the cells that were not saved along', async (_what, change, to) => {
  await openAndType()
  await act(async () => { await change() })
  expect(vault.files.has(PATH)).toBe(false)
  expect(vault.files.get(to)).toContain('typed')
})

it('a duplicate has them too', async () => {
  await openAndType()
  let copy = ''
  await act(async () => { copy = await duplicateFileOrch(PATH) })
  expect(vault.files.get(copy)).toContain('typed')
})

it('it is said to be edited, though the save ends that, so that it opens in the editor again', async () => {
  const moved = vi.fn()
  const stop = onFileMovedBlock(moved)
  await openAndType()
  await act(async () => { await renameVaultPathOrch(PATH, 'b.csv') })
  expect(moved).toHaveBeenCalledWith(PATH, 'tables/b.csv', [PATH])
  stop()
})

it('nothing is renamed when they cannot be saved', async () => {
  await openAndType()
  vault.fs.write = async () => { throw new Error('disk full') }
  await act(async () => { await expect(renameVaultPathOrch(PATH, 'b.csv')).rejects.toThrow('“a.csv” is open with changes that could not be saved') })
  expect(vault.files.has(PATH)).toBe(true)
  expect(vault.files.has('tables/b.csv')).toBe(false)
})

it('a file that is closed, or beside the one that moves, is not asked', async () => {
  const saveFirst = vi.fn(async () => true)
  const stops = [holdOpenFileBlock(() => ({ path: 'tables/ab.csv', saveFirst })), holdOpenFileBlock(() => ({ path: null, saveFirst }))]
  const closed = holdOpenFileBlock(() => ({ path: PATH, saveFirst }))
  closed()
  const moved = vi.fn()
  stops.push(onFileMovedBlock(moved))
  await renameVaultPathOrch(PATH, 'b.csv')
  expect(saveFirst).not.toHaveBeenCalled()
  expect(moved).toHaveBeenCalledWith(PATH, 'tables/b.csv', [])
  stops.forEach(stop => stop())
})

it('a rename waits for the last words of a page that has just gone away', async () => {
  const { write } = vault.fs
  vault.fs.write = async (...args) => { await new Promise(resolve => setTimeout(resolve, 30)); return write.apply(vault.fs, args) }
  const view = await openAndType()
  view.unmount()
  await act(async () => { await renameVaultPathOrch('tables', 'sheets') })
  await settle(); await settle(); await settle()
  expect(vault.files.get('sheets/a.csv')).toContain('typed')
  expect(JSON.stringify({ ...localStorage })).not.toContain('could not be saved')
})
