// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ProjectBlock } from '@/services/lego_blocks/units/projectBlock'

// Settings, Projects: a row opens its sheet, and nothing typed is lost before it is saved or let go.

const store = vi.hoisted(() => ({ projects: [] as unknown[], update: vi.fn(), add: vi.fn(), remove: vi.fn() }))
vi.mock('@/components/lego_blocks/hooks/shared/useProjectsBlock', () => ({ useProjectsBlock: () => ({ projects: store.projects, loading: false, refresh: async () => {} }) }))
vi.mock('@/services/lego_blocks/integrations/projectRegistryLoaderBlock', () => ({ loadProjectRegistryBlock: async () => {} }))
vi.mock('@/services/lego_blocks/integrations/projectsStorageBlock', async (original) => ({
  ...await original<object>(), readProjectsStateBlock: async () => ({ status: 'ok' }), updateProjectBlock: store.update, addProjectBlock: store.add, removeProjectBlock: store.remove,
}))
// The app's fields are the editor, which jsdom cannot type into
vi.mock('@/components/lego_blocks/units/ui/FieldsBlock', async (original) => ({
  ...await original<object>(),
  TextFieldBlock: ({ label, value, onChange, error }: { label: string; value: string; onChange: (next: string) => void; error?: string }) => (
    <><input aria-label={label} value={value} onChange={event => onChange(event.target.value)} />{error}</>
  ),
}))
const { default: ProjectsSettingsBlock } = await import('@/components/lego_blocks/integrations/ProjectsSettingsBlock')

const project = (uuid: string, name: string, over: Partial<ProjectBlock> = {}) => ({
  uuid, key: name, name, mission: '', description: '', roots: [`projects/${uuid}`], aliases: [], group: '', color: '', kind: '', ...over,
}) as ProjectBlock
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const sheet = () => within(screen.getByRole('dialog'))
const kind = () => screen.getByLabelText('Kind of work for Garden') as HTMLSelectElement
const pickKind = () => { fireEvent.click(button(/Garden/)); const picked = kind().options[1].value; fireEvent.change(kind(), { target: { value: picked } }); return picked }

beforeEach(() => {
  store.projects = [project('garden', 'Garden', { roots: ['projects/garden', '/code/garden'] }), project('tides', 'Tides', { roots: [] })]
  for (const call of [store.update, store.add, store.remove]) call.mockReset()
})
afterEach(cleanup)

it('closing keeps what was changed and the row says so; Cancel lets it go', () => {
  render(<ProjectsSettingsBlock />)
  expect(screen.getByText('No folders, so no session finds it')).toBeTruthy()
  const picked = pickKind()
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByText('Not saved yet')).toBeTruthy()
  fireEvent.click(button(/Garden/))
  expect(kind().value).toBe(picked)
  fireEvent.click(button('Cancel'))
  expect(screen.queryByText('Not saved yet')).toBeNull()
})

it('saves every field, lists by line, and closes', async () => {
  store.update.mockResolvedValue(store.projects[0])
  render(<ProjectsSettingsBlock />)
  const picked = pickKind()
  fireEvent.click(button('Save'))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(store.update).toHaveBeenCalledWith('garden', { name: 'Garden', key: 'Garden', mission: '', description: '', roots: ['projects/garden', '/code/garden'], aliases: [], group: '', color: '', kind: picked })
})

it('a file that may not be written says so and stays open, until something is changed or it is opened again', async () => {
  store.update.mockResolvedValue(null)
  render(<ProjectsSettingsBlock />)
  pickKind()
  fireEvent.click(button('Save'))
  await screen.findByText(/Could not read projects.json/)
  fireEvent.change(kind(), { target: { value: '' } })
  expect(screen.queryByText(/Could not read projects.json/)).toBeNull()
})

it('deletes only after asking', async () => {
  render(<ProjectsSettingsBlock />)
  fireEvent.click(button(/Garden/))
  fireEvent.click(button('Delete project'))
  await screen.findByText('Delete the project “Garden”?')
  expect(store.remove).not.toHaveBeenCalled()
  fireEvent.click(screen.getAllByRole('button', { name: 'Delete project' }).reverse()[0])
  await waitFor(() => expect(store.remove).toHaveBeenCalledWith('garden'))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

it('a new project keeps its typed name through Cancel, and opens once it is added', async () => {
  store.add.mockResolvedValueOnce(null).mockResolvedValueOnce({ uuid: 'tides' })
  render(<ProjectsSettingsBlock />)
  fireEvent.click(button('New project'))
  fireEvent.change(sheet().getByLabelText('Name'), { target: { value: 'Kites' } })
  fireEvent.click(button('Cancel'))
  fireEvent.click(button('New project'))
  expect((sheet().getByLabelText('Name') as HTMLInputElement).value).toBe('Kites')
  fireEvent.click(button('Add project'))
  await screen.findByText(/Could not read projects.json/)
  fireEvent.click(button('Cancel'))
  fireEvent.click(button('New project'))
  expect(screen.queryByText(/Could not read projects.json/)).toBeNull()
  fireEvent.click(button('Add project'))
  await waitFor(() => expect(screen.getByLabelText('Kind of work for Tides')).toBeTruthy())
  expect(store.add).toHaveBeenLastCalledWith({ name: 'Kites', mission: '', key: 'Kites' })
})

it('shows and saves a change made elsewhere meanwhile, beside what was typed here', async () => {
  store.update.mockResolvedValue(store.projects[0])
  const { rerender } = render(<ProjectsSettingsBlock />)
  store.projects = [project('garden', 'Garden', { roots: ['projects/garden', '/code/garden', '/code/beds'] }), project('tides', 'Tides', { roots: ['tides'] })]
  rerender(<ProjectsSettingsBlock />)
  expect(screen.queryByText('Not saved yet')).toBeNull()
  const picked = pickKind()
  fireEvent.click(button('Save'))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(store.update.mock.calls[0][1]).toMatchObject({ roots: ['projects/garden', '/code/garden', '/code/beds'], kind: picked })
})
