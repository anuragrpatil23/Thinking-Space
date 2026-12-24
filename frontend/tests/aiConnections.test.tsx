// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

// Settings, AI connections: a quiet row for each AI, and its sheet, where a key is tried before it is kept.

const api = vi.hoisted(() => ({ read: vi.fn(), save: vi.fn(), remove: vi.fn(), move: vi.fn(), retry: vi.fn(), chat: vi.fn(), discover: vi.fn(), local: { up: true as boolean | null, model: 'big-model', notices: [] } }))
vi.mock('@/services/orchestrators/aiCredentialsOrch', () => ({ readAiKeysStateOrch: api.read, tryAndSaveAiKeyOrch: api.save, removeAiKeyOrch: api.remove, moveLocalServerOrch: api.move, retryMovingAiKeysOrch: api.retry }))
vi.mock('@/services/orchestrators/chatOrch', () => ({ sendChatWithTelemetryOrch: api.chat }))
vi.mock('@/services/lego_blocks/units/intelligence/localServerDiscoveryBlock', () => ({ discoverLocalServersBlock: api.discover }))
vi.mock('@/components/lego_blocks/hooks/shared/useLocalModelBlock', () => ({ useLocalModelBlock: () => ({ local: api.local, refresh: async () => {} }) }))
vi.mock('@/components/lego_blocks/integrations/LocalModelSettingsBlock', () => ({ localModelPlaceBlock: () => 'on this Mac' }))
vi.mock('@/components/lego_blocks/integrations/ClaudePlanUsageRowBlock', () => ({ default: () => null }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', async (original) => ({ ...await original<object>(), isElectron: () => true }))
interface Sheet { name: string; status: string; savedHint: string | null; keptHow: string; extraFields?: ReactNode; saveAndTest: (key: string) => Promise<{ message?: string }>; test: () => Promise<{ message?: string }>; remove?: () => Promise<void>; onClose: () => void }
let sheet: Sheet
vi.mock('@/components/lego_blocks/integrations/ConnectionKeySheetBlock', () => ({
  ConnectionKeySheetBlock: (props: Sheet) => { sheet = props; return <section aria-label={`${props.name} sheet`}><output>{props.status}</output>{props.extraFields}<button onClick={props.onClose}>Close sheet</button></section> },
}))
const { default: AiConnectionsBlock } = await import('@/components/lego_blocks/integrations/AiConnectionsBlock')

const keys = (over: object = {}) => ({
  keys: {
    problem: null, claude: { saved: true, hint: '7Qa2' }, openai: { saved: false, hint: '' }, azure: { saved: true, hint: '', endpoint: 'e', deployment: 'd', apiVersion: 'v' },
    local: { saved: true, hint: '', hasKey: false, baseUrl: 'http://127.0.0.1:1234/v1', model: '' }, ...over,
  },
  unmoved: { ids: [] as string[], why: null },
})
const snapshot = { providers: [{ id: 'claude-cli', available: true, configured: true, defaultModel: null }, { id: 'anthropic', available: true }] }
const onChanged = vi.fn()
const show = () => render(<AiConnectionsBlock snapshot={snapshot as never} refreshing={false} onRefresh={() => {}} onChanged={onChanged} />)
const open = async (name: RegExp) => fireEvent.click(await screen.findByRole('button', { name }))
const status = () => document.querySelector('output')!.textContent

beforeEach(() => { api.read.mockResolvedValue(keys()); api.local.up = true })
afterEach(() => { cleanup(); vi.resetAllMocks() })

it('keeps a key only through its try, and marks a saved one the service refuses', async () => {
  show()
  await open(/Claude API/)
  expect([sheet.savedHint, status()]).toEqual(['7Qa2', 'saved'])
  api.chat.mockRejectedValue(new Error('401 unauthorized'))
  expect((await sheet.test()).message).toBe('Anthropic did not accept this key. It may have been revoked: make a new one at console.anthropic.com and paste it here.')
  await waitFor(() => expect(status()).toBe('refused'))
  api.save.mockImplementation(async (_id: string, _key: object, ping: () => Promise<object>) => ping())
  api.chat.mockResolvedValue({ response: { content: 'ready' } })
  await sheet.saveAndTest('sk-ant-new')
  expect(api.save.mock.calls[0].slice(0, 2)).toEqual(['claude', { apiKey: 'sk-ant-new' }])
  expect(api.chat.mock.lastCall!.slice(0, 1).concat(api.chat.mock.lastCall!.slice(2))).toEqual(['claude', { draft: true }, { useCase: 'settings-test' }])
  await waitFor(() => expect(status()).toBe('saved'))
  expect(onChanged).toHaveBeenCalledTimes(1)
  await sheet.remove!()
  expect(api.remove).toHaveBeenCalledWith('claude')
})

it('sends what was typed for Azure and for the local server, and forgets it when closed', async () => {
  api.save.mockResolvedValue({ ok: true })
  show()
  await open(/Azure OpenAI/)
  fireEvent.change(screen.getByLabelText('Azure deployment'), { target: { value: 'other' } })
  await sheet.saveAndTest('k')
  expect(api.save).toHaveBeenLastCalledWith('azure', { apiKey: 'k', endpoint: 'e', deployment: 'other', apiVersion: 'v' }, expect.any(Function))
  fireEvent.click(screen.getByText('Close sheet'))
  await open(/Azure OpenAI/)
  expect((screen.getByLabelText('Azure deployment') as HTMLInputElement).value).toBe('d')
  fireEvent.click(screen.getByText('Close sheet'))
  await open(/Local model/)
  expect([sheet.savedHint, status()]).toEqual(['none', 'connected'])
  api.discover.mockResolvedValue([{ baseUrl: 'http://127.0.0.1:8080/v1', runtime: 'MLX', models: ['m1'] }])
  fireEvent.click(screen.getByText('Find servers on this Mac'))
  fireEvent.click(await screen.findByText('MLX · 127.0.0.1:8080'))
  await sheet.saveAndTest('')
  expect(api.save).toHaveBeenLastCalledWith('local', { baseUrl: 'http://127.0.0.1:8080/v1', apiKey: '', model: 'm1' }, expect.any(Function))
})

it('offers another port when the local server is silent', async () => {
  api.local.up = false
  api.discover.mockResolvedValue([{ baseUrl: 'http://127.0.0.1:8080/v1', runtime: 'MLX', models: [] }])
  api.move.mockResolvedValue(undefined)
  show()
  await open(/Local model/)
  fireEvent.click(await screen.findByText('Use MLX at 127.0.0.1:8080'))
  expect(api.move).toHaveBeenCalledWith('http://127.0.0.1:8080/v1')
  expect((screen.getByLabelText('Local server address') as HTMLInputElement).value).toBe('http://127.0.0.1:8080/v1')
  await waitFor(() => expect(onChanged).toHaveBeenCalled())
})

it('says which keys could not be moved, and folds what is not set up', async () => {
  api.read.mockResolvedValue({ ...keys(), unmoved: { ids: ['claude'], why: 'Locked.' } })
  const { container } = show()
  await screen.findByText('Some AI keys are not protected yet')
  expect(container.textContent).toContain('Key ending …7Qa2')
  expect(container.textContent).toMatch(/Add an AI\s*OpenAI/)
  await open(/Claude API/)
  expect(sheet.keptHow).toBe('')
  fireEvent.click(screen.getByText('Close sheet'))
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  await waitFor(() => expect(api.retry).toHaveBeenCalled())
  await open(/Claude Code/)
  expect(screen.getByText(/signed in on this Mac/)).toBeTruthy()
})
