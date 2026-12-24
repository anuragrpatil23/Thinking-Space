// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useExplorerFileActionsBlock } from '@/components/lego_blocks/hooks/shared/useExplorerFileActionsBlock'
import VaultExplorerBlock from '@/components/lego_blocks/integrations/VaultExplorerBlock'

// Rename, move, duplicate and delete work only where canChangeVaultPathsOrch says so. Elsewhere each only
// threw, and the menu of the iPhone and iPad offered all four.
const moved = vi.hoisted(() => vi.fn(async (path: string, folder: string) => [folder, path.split('/').pop()].filter(Boolean).join('/')))
const can = vi.hoisted(() => ({ change: false }))
vi.mock('@/services/orchestrators/fileSystemOrch', async (load) => ({
  ...await load<object>(),
  canChangeVaultPathsOrch: () => can.change,
  canDeleteVaultPathsOrch: () => can.change,
  createFileOrch: async () => 'New File.md',
  listFolders: async () => ['Projects', 'Projects/Garden'],
  listFolderEntries: async () => ({ folders: [], files: [] }),
  moveVaultPathOrch: moved,
}))

let files = ['top.md']
function Explorer() {
  const { actions, dialogs } = useExplorerFileActionsBlock({ openFile: () => {}, followMove: () => {}, dropDeleted: () => {} })
  return <><VaultExplorerBlock loadEntries={async () => ({ folders: [], files })} onOpenFile={() => {}} {...actions} />{dialogs}</>
}
const row = async (name: string) => { await waitFor(() => expect(document.querySelector(`[data-path="${name}"]`)).not.toBeNull()); return document.querySelector<HTMLElement>(`[data-path="${name}"]`)! }
const FOUR = ['Rename', 'Duplicate', 'Delete']

afterEach(() => { cleanup(); files = ['top.md']; document.documentElement.removeAttribute('data-ltm-ios') })

it('on the iPhone and iPad the menu leaves out what cannot be done there', async () => {
  can.change = false
  document.documentElement.setAttribute('data-ltm-ios', '')
  render(<Explorer />)
  fireEvent.contextMenu(await row('top.md'))
  expect(screen.getByText('Open in new tab')).toBeTruthy()
  for (const label of FOUR) expect(screen.queryByText(label)).toBeNull()
})

it('a new file does not open a name field that could not keep the name', async () => {
  can.change = false
  render(<Explorer />)
  fireEvent.contextMenu(await row('top.md'))
  files = ['New File.md', 'top.md']
  fireEvent.click(screen.getByText('New file'))
  await row('New File.md')
  await act(async () => { await new Promise(done => setTimeout(done, 40)) })
  expect(screen.queryByLabelText('Rename file')).toBeNull()
})

it('where they work, they are all there', async () => {
  can.change = true
  render(<Explorer />)
  fireEvent.contextMenu(await row('top.md'))
  for (const label of FOUR) expect((screen.getByText(label).closest('button') as HTMLButtonElement).disabled).toBe(false)
})

it('on the iPhone a file is moved by choosing a folder, and Undo brings it back', async () => {
  can.change = true
  document.documentElement.setAttribute('data-ltm-ios', '')
  moved.mockClear()
  render(<Explorer />)
  fireEvent.contextMenu(await row('top.md'))
  fireEvent.click(screen.getByText('Move to…'))
  fireEvent.click(await screen.findByText('Garden'))
  await waitFor(() => expect(moved).toHaveBeenCalledWith('top.md', 'Projects/Garden'))
  fireEvent.click(await screen.findByText('Undo'))
  await waitFor(() => expect(moved).toHaveBeenLastCalledWith('Projects/Garden/top.md', ''))
})
