// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

// Settings, developer setup: tools, Edit Mode, and the folder the app is built from.

vi.mock('@/services/lego_blocks/integrations/fsBlock', async (original) => ({ ...await original<object>(), isElectron: () => true }))
vi.mock('@/components/lego_blocks/integrations/SourceEnvCheckBlock', () => ({ default: () => null }))
vi.mock('@/components/lego_blocks/integrations/AppRebuildBlock', () => ({ default: () => null }))
const { default: DeveloperSetupBlock } = await import('@/components/lego_blocks/integrations/DeveloperSetupBlock')

const api = { sourceConfigGet: vi.fn(), sourceConfigSet: vi.fn(), sourceEnvCheck: vi.fn(), sourceSelectFolder: vi.fn() }
const config = (over: object = {}) => ({ mode: 'locked', sourcePath: '/code/app', vitePort: 1, viteRunning: false, ...over })
beforeEach(() => {
  Object.assign(window, { electronAPI: api })
  api.sourceEnvCheck.mockResolvedValue({ nodeVersion: '22', nodeMeetsMinimum: true, npmVersion: '10', depsInstalled: true, isGitRepo: true, gitBranch: 'garden' })
})
afterEach(() => { cleanup(); vi.resetAllMocks(); Reflect.deleteProperty(window, 'electronAPI') })

it('turning Edit Mode on is saved and asks for a restart', async () => {
  api.sourceConfigGet.mockResolvedValue(config())
  render(<DeveloperSetupBlock />)
  fireEvent.click(await screen.findByRole('switch', { name: 'Edit mode' }))
  await screen.findByText('Restart needed')
  expect(api.sourceConfigSet).toHaveBeenCalledWith({ mode: 'live-source' })
  expect(screen.queryByText('Ready, Edit Mode is on.')).toBeNull()
})

it('says when it is ready, and why another folder was not taken', async () => {
  api.sourceConfigGet.mockResolvedValue(config({ mode: 'live-source', viteRunning: true }))
  render(<DeveloperSetupBlock />)
  await screen.findByText('Ready, Edit Mode is on.')
  expect(screen.getByText('garden')).toBeTruthy()
  api.sourceSelectFolder.mockResolvedValue('/code/other')
  api.sourceConfigSet.mockRejectedValueOnce(new Error('Not the app'))
  const change = screen.getByText('Change')
  fireEvent.click(change)
  await screen.findByText('Not the app')
  expect(screen.getByText('/code/app')).toBeTruthy()
  fireEvent.click(change)
  await screen.findByText('/code/other')
  expect(screen.queryByText('Not the app')).toBeNull()
})
