// @vitest-environment jsdom
// A table with cells not saved yet. docs/contracts/DURABILITY.md.

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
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

vi.mock('@/services/orchestrators/fileSystemOrch', async (original) => ({
  ...await original<object>(),
  canChangeVaultPathsOrch: () => true,
  renameVaultPathOrch: async (path: string, name: string) => {
    const next = path.replace(/[^/]+$/, name)
    await vault.fs.write(next, await vault.fs.read(path))
    await vault.fs.delete(path)
    return next
  },
}))
vi.mock('@/components/lego_blocks/units/ui/InlineEditorBlock', async (original) => ({
  ...await original<object>(),
  default: ({ onSubmit, onCommit }: Record<string, ((text: string) => void) | undefined>) => (
    <button onClick={() => (onSubmit ?? onCommit)?.('b.csv')}>name it b.csv</button>
  ),
}))

const { default: TableDocumentBlock } = await import('@/components/lego_blocks/integrations/TableDocumentBlock')
const PATH = 'tables/a.csv'
let vault: ReturnType<typeof createMemoryVaultFsBlock>
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 50)) })

async function open(onClose = () => {}) {
  const view = render(<TableDocumentBlock path={PATH} onOpenPathForEdit={() => {}} initialMode="edit" showCloseButton onClose={onClose} />)
  await waitFor(() => screen.getByText('type in the grid'))
  await settle()
  act(() => { fireEvent.click(screen.getByText('type in the grid')) })
  return view
}

beforeEach(() => {
  localStorage.clear()
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver
  resetVaultFSInstance()
  vault = createMemoryVaultFsBlock({ [PATH]: 'old,b\n' })
  setVaultFSInstance(vault.fs)
})
afterEach(() => { cleanup(); resetVaultFSInstance() })

it('is saved by the close button', async () => {
  const onClose = vi.fn()
  await open(onClose)
  act(() => { fireEvent.click(screen.getByRole('button', { name: 'Close' })) })
  await waitFor(() => expect(onClose).toHaveBeenCalled())
  expect(vault.files.get(PATH)).toContain('typed')
})

it('stays open when it cannot be saved', async () => {
  const onClose = vi.fn()
  await open(onClose)
  vault.fs.write = async () => { throw new Error('disk full') }
  act(() => { fireEvent.click(screen.getByRole('button', { name: 'Close' })) })
  await waitFor(() => screen.getByText('disk full'))
  await settle()
  expect(onClose).not.toHaveBeenCalled()
})

it('is saved when another page takes its place', async () => {
  const view = await open()
  view.unmount()
  await waitFor(() => expect(vault.files.get(PATH)).toContain('typed'))
})

it('is taken along by a rename', async () => {
  await open()
  act(() => { fireEvent.click(screen.getByTitle('Rename file')) })
  act(() => { fireEvent.click(screen.getByText('name it b.csv')) })
  await waitFor(() => expect(vault.files.get('tables/b.csv')).toContain('typed'))
})

it('is kept as a draft when it cannot be saved on the way out', async () => {
  const view = await open()
  vault.fs.write = async () => { throw new Error('disk full') }
  view.unmount()
  await settle()
  expect(Object.values({ ...localStorage }).join('')).toContain('typed')
})

it('is saved before the app quits', async () => {
  let quit: (done: () => void) => void = () => {}
  const bridge = window as unknown as { electronAPI?: unknown }
  bridge.electronAPI = { onFlushBeforeQuit: (handler: typeof quit) => { quit = handler; return () => {} } }
  await open()
  delete bridge.electronAPI
  await act(async () => { await new Promise<void>(resolve => { quit(resolve); setTimeout(resolve, 500) }) })
  expect(vault.files.get(PATH)).toContain('typed')
})

it('leaves no draft when it is closed while a save runs', async () => {
  const { write } = vault.fs
  const view = await open()
  vault.fs.write = async (...args) => { await new Promise(resolve => setTimeout(resolve, 40)); return write.apply(vault.fs, args) }
  fireEvent.click(screen.getByLabelText('Close'))
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)) })
  view.unmount()
  await settle(); await settle(); await settle()
  expect(vault.files.get(PATH)).toContain('typed')
  expect(JSON.stringify({ ...localStorage })).not.toContain('could not be saved')
  expect([...vault.files.keys()].filter(path => path.includes('drafts/'))).toEqual([])
})
