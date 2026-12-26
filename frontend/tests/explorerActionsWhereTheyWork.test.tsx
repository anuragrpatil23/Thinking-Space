// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useDeletePathBlock } from '@/components/lego_blocks/hooks/shared/useDeletePathBlock'
import { useExplorerFileActionsBlock } from '@/components/lego_blocks/hooks/shared/useExplorerFileActionsBlock'
import VaultExplorerBlock from '@/components/lego_blocks/integrations/VaultExplorerBlock'

// Rename, move, duplicate and delete work only where canChangeVaultPathsOrch says so. Elsewhere each only
// threw, and the menu of the iPhone and iPad offered all four.
const moved = vi.hoisted(() => vi.fn(async (path: string, folder: string) => [folder, path.split('/').pop()].filter(Boolean).join('/')))
const trashed = vi.hoisted(() => vi.fn(async () => null))
let held: string[] = []
let links: string[] = []
const can = vi.hoisted(() => ({ change: false }))
vi.mock('@/services/orchestrators/fileSystemOrch', async (load) => ({
  ...await load<object>(),
  canChangeVaultPathsOrch: () => can.change,
  canDeleteVaultPathsOrch: () => can.change,
  createFileOrch: async () => 'New File.md',
  listFolders: async () => ['Projects', 'Projects/Garden'],
  listFolderEntries: async () => ({ folders: [], files: held }),
  isLinkPathOrch: async (path: string) => links.includes(path),
  trashVaultPathOrch: trashed,
  moveVaultPathOrch: moved,
}))

let files = ['top.md']
function Explorer() {
  const { actions, dialogs } = useExplorerFileActionsBlock({ openFile: () => {} })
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
  fireEvent.click(screen.getByText('New note'))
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

it('before a folder is deleted it says where it goes and what goes with it', async () => {
  can.change = true
  trashed.mockClear()
  render(<Explorer />)
  await row('top.md')
  held = ['a.md', 'b.md']
  let done: unknown
  function Deleting() {
    const { actions, dialogs } = useExplorerFileActionsBlock({ openFile: () => {} })
    return <><button onClick={() => { done = actions.onDeleteFolder!('Old') }}>Ask</button>{dialogs}</>
  }
  render(<Deleting />)
  fireEvent.click(screen.getByText('Ask'))
  expect(await screen.findByText('Move the folder “Old” to Recently Deleted?')).toBeTruthy()
  expect(screen.getByText('It holds 2 files. They go with it.')).toBeTruthy()
  expect(trashed).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Move to Recently Deleted' }))
  await act(async () => { await done })
  expect(trashed).toHaveBeenCalledWith('Old')
})

it.each([
  ['folder', 'deleteFolder', 'Linked', 'It is a link to a folder elsewhere. Only the link goes; the files stay where they are.'],
  ['file', 'deleteFile', 'linked.md', 'It is a link to a file elsewhere. Only the link goes; the file stays where it is.'],
] as const)('of a link to a %s it says that only the link goes', async (_kind, action, path, words) => {
  can.change = true
  held = ['a.md', 'b.md']
  links = [path]
  function Asking() {
    const { confirmDialog, ...actions } = useDeletePathBlock()
    return <><button onClick={() => { void actions[action](path) }}>Ask</button>{confirmDialog}</>
  }
  render(<Asking />)
  fireEvent.click(screen.getByText('Ask'))
  expect(await screen.findByText(words)).toBeTruthy()
  expect(screen.queryByText(/go with it/)).toBeNull()
  links = []
})
