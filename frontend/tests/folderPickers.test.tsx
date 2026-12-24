// @vitest-environment jsdom
import { useState } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

// Choosing a folder: the dropdowns that go a level down at a time, and the tree.

const vault = vi.hoisted(() => ({ folders: {} as Record<string, string[]>, mkdir: vi.fn() }))
vi.mock('@/services/lego_blocks/integrations/folderChildrenCacheBlock', () => ({
  fetchFolderChildrenBlock: async (path: string) => vault.folders[path] ?? [],
  invalidateFolderChildrenBlock: () => {},
}))
vi.mock('@/services/lego_blocks/integrations/fsBlock', async (original) => ({ ...await original<object>(), getVaultFS: () => ({ mkdir: vault.mkdir }) }))
vi.mock('@/services/orchestrators/fileSystemOrch', async (original) => ({
  ...await original<object>(), getVaultPathKind: async (path: string) => (path in vault.folders ? 'folder' : 'missing'),
}))
// The app's field is the editor, which jsdom cannot type into
vi.mock('@/components/lego_blocks/units/ui/ComposerBlock', async (original) => ({
  ...await original<object>(),
  FieldActionBlock: ({ value, onChange, onAction, actionLabel, ariaLabel }: { value: string; onChange: (next: string) => void; onAction: () => void; actionLabel: string; ariaLabel: string }) => (
    <><input aria-label={ariaLabel} value={value} onChange={event => onChange(event.target.value)} /><button onClick={onAction}>{actionLabel}</button></>
  ),
}))
const { default: FolderPickDialogBlock } = await import('@/components/lego_blocks/integrations/FolderPickDialogBlock')
const { default: FolderTreePickerBlock } = await import('@/components/lego_blocks/integrations/FolderTreePickerBlock')

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

beforeEach(() => {
  vault.folders = { '': ['garden', 'tides'], garden: ['beds', 'seeds'], 'garden/beds': [], 'garden/seeds': [], tides: [] }
  vault.mkdir.mockReset()
  localStorage.setItem('recents', JSON.stringify([['garden', 'seeds'], ['gone', 'away']]))
})
afterEach(cleanup)

it('the dropdowns go deeper, take a new folder, and say whether it exists', async () => {
  const onPick = vi.fn()
  render(<FolderPickDialogBlock title="Where" storageKey="recents" onPick={onPick} onClose={() => {}} />)
  fireEvent.change(await screen.findByLabelText('Folder'), { target: { value: 'garden' } })
  await screen.findByText('Using existing folder')
  fireEvent.click(await screen.findByRole('button', { name: 'Go deeper' }))
  fireEvent.change(await screen.findByLabelText('Subfolder'), { target: { value: 'beds' } })
  await screen.findByText('garden/beds')
  // What is shown is what is handed over
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Go deeper' })).toBeNull())
  fireEvent.click(button('Choose folder'))
  expect(onPick).toHaveBeenLastCalledWith('garden/beds')
  type('Add new folder segment', 'roses/red')
  fireEvent.click(button('Add'))
  await screen.findByText('Folder does not exist yet. It will be created on save.')
  expect(screen.getByText('Appended: roses / red')).toBeTruthy()
  fireEvent.click(button('Choose folder'))
  expect(onPick).toHaveBeenLastCalledWith('garden/beds/roses/red')
})

it('a recent folder fills the dropdowns; what is gone is appended', async () => {
  const onPick = vi.fn()
  render(<FolderPickDialogBlock title="Where" startAt="garden/beds" storageKey="recents" onPick={onPick} onClose={() => {}} />)
  await screen.findByText('garden/beds')
  fireEvent.click(button('garden / seeds'))
  await waitFor(() => expect((screen.getByLabelText('Subfolder') as HTMLSelectElement).value).toBe('seeds'))
  fireEvent.click(button('gone / away'))
  await screen.findByText('Appended: gone / away')
  fireEvent.click(button('Choose folder'))
  expect(onPick).toHaveBeenCalledWith('gone/away')
})

function Tree(props: { bare?: boolean; filter?: string }) {
  const [value, setValue] = useState('')
  return <><output>{value}</output><FolderTreePickerBlock value={value} onChange={setValue} {...props} /></>
}

it.each([false, true])('the tree opens what is chosen, folds, and makes a folder in it (bare: %s)', async (bare) => {
  render(<Tree bare={bare} />)
  await screen.findByText('garden')
  fireEvent.click(button('New folder'))
  type('New folder name', 'x')
  fireEvent.click(button('Create'))
  await screen.findByText('Pick a parent folder first.')
  // What was open stays open from one mount to the next
  if (!bare) fireEvent.click(screen.getByTitle('garden'))
  else { expect(screen.getByText('beds')).toBeTruthy(); fireEvent.click(screen.getByTitle('garden')) }
  await screen.findByText('beds')
  vault.mkdir.mockImplementation(async (path: string) => { vault.folders.garden = ['beds', 'herbs', 'seeds']; vault.folders[path] = [] })
  type('New folder name', '/herbs/')
  fireEvent.click(button('Create'))
  await screen.findByTitle('garden/herbs')
  expect(vault.mkdir).toHaveBeenCalledWith('garden/herbs')
  await waitFor(() => expect(document.querySelector('output')!.textContent).toBe('garden/herbs'))
  type('Filter folders', 'SEED')
  expect(screen.queryByTitle('garden')).toBeNull()
  expect(screen.getByTitle('garden/seeds')).toBeTruthy()
  type('Filter folders', '')
  fireEvent.click(button('Collapse garden'))
  expect(screen.queryByTitle('garden/seeds')).toBeNull()
  fireEvent.click(button('Expand garden'))
  expect(screen.getByTitle('garden/seeds')).toBeTruthy()
})
