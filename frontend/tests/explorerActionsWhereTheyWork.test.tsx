// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useExplorerFileActionsBlock } from '@/components/lego_blocks/hooks/shared/useExplorerFileActionsBlock'
import VaultExplorerBlock from '@/components/lego_blocks/integrations/VaultExplorerBlock'

// Rename, move, duplicate and delete work only where canChangeVaultPathsOrch says so. Elsewhere each only
// threw, and the menu of the iPhone and iPad offered all four.
const can = vi.hoisted(() => ({ change: false }))
vi.mock('@/services/orchestrators/fileSystemOrch', async (load) => ({
  ...await load<object>(),
  canChangeVaultPathsOrch: () => can.change,
  createFileOrch: async () => 'New File.md',
}))

let files = ['top.md']
function Explorer() {
  const { actions } = useExplorerFileActionsBlock({ openFile: () => {}, followMove: () => {}, dropDeleted: () => {} })
  return <VaultExplorerBlock loadEntries={async () => ({ folders: [], files })} onOpenFile={() => {}} {...actions} />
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
