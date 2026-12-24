// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'

// AI help in the editor: which provider and model answer, one request at a time, and a suggestion kept until it is used or let go.

const api = vi.hoisted(() => ({ run: vi.fn(), resolve: vi.fn(), setProvider: vi.fn(), setModel: vi.fn(), setThink: vi.fn(), list: vi.fn(), record: vi.fn() }))
vi.mock('@/services/orchestrators/aiAssistOrch', () => ({ runAiAssistOrch: api.run }))
vi.mock('@/services/orchestrators/aiSettingsOrch', () => ({ resolveAiSelectionOrch: api.resolve }))
vi.mock('@/services/lego_blocks/integrations/aiProviderBlock', () => ({ listProviderModelsBlock: () => ['big', 'small'] }))
vi.mock('@/services/lego_blocks/integrations/aiSettingsBlock', () => ({ resolveAiThinkingForScopeProviderBlock: () => false, setSelectedAiProviderForScopeBlock: api.setProvider, setSelectedAiModelForScopeBlock: api.setModel, setSelectedAiThinkingForScopeBlock: api.setThink }))
vi.mock('@/services/orchestrators/aiAssistPromptHistoryOrch', () => ({ listAiAssistPromptHistoryOrch: api.list, recordAiAssistPromptHistoryOrch: api.record }))
vi.mock('@/services/lego_blocks/integrations/intelligence/localModelBlock', () => ({ currentLocalModelBlock: () => ({ profile: { hasReasoningMode: true } }) }))
const { useAiAssistRuntimeBlock } = await import('@/components/lego_blocks/hooks/integrations/useAiAssistRuntimeBlock')

const selection = { provider: 'opensource-ai', model: ' mine ', providers: [{ provider: 'opensource-ai', label: 'Local', available: true, model: 'big' }] }
const start = async () => {
  const { result } = renderHook(() => useAiAssistRuntimeBlock({ scope: 'markdown_editor' as never, useCase: 'test', syncedModelScopes: ['steward_metadata' as never], syncedProviderScopes: ['steward_metadata' as never] }))
  await waitFor(() => expect(result.current.aiSelectionLoading).toBe(false))
  return result
}
beforeEach(() => { vi.resetAllMocks(); api.resolve.mockResolvedValue(selection); api.list.mockResolvedValue([{ prompt: 'old' }]) })

it('knows who answers, and saves a choice for every scope that goes with it', async () => {
  const now = await start()
  expect([now.current.selectedProvider, now.current.selectedModelOptions, now.current.thinkEnabled, now.current.showThinkToggle]).toEqual(['opensource-ai', ['mine', 'big', 'small'], false, true])
  act(() => now.current.setSelectedModel(' new '))
  expect(api.setModel.mock.calls).toEqual([['markdown_editor', 'opensource-ai', 'new'], ['steward_metadata', 'opensource-ai', 'new']])
  expect([now.current.selectedModel, now.current.selectedModelOptions[0]]).toEqual(['new', 'new'])
  await act(async () => now.current.setSelectedProvider('claude' as never))
  expect([api.setProvider.mock.calls.length, api.resolve.mock.calls.length]).toEqual([2, 2])
  act(() => now.current.setThinkEnabled(true))
  expect(api.setThink).toHaveBeenCalledWith('markdown_editor', 'opensource-ai', true)
})

it('refuses without text or a prompt, and asks once at a time', async () => {
  const now = await start()
  await act(async () => { await now.current.runAssistAction('improve' as never, '  ') })
  expect(now.current.assistError).toBe('Add some text before running AI assist.')
  await act(async () => { await now.current.runAssistAction('custom', 'text', ' ') })
  expect(now.current.assistResultPill).toEqual({ tone: 'error', text: 'Prompt is required' })
  expect(api.run).not.toHaveBeenCalled()
  let answer = (_: object) => {}
  api.run.mockImplementation(() => new Promise(done => { answer = done }))
  api.record.mockResolvedValue([{ prompt: 'shorter' }])
  act(() => { void now.current.runAssistAction('custom', 'text', ' shorter ') })
  await waitFor(() => expect(api.run).toHaveBeenCalledTimes(1))
  expect(api.run.mock.calls[0][0]).toMatchObject({ provider: 'opensource-ai', action: 'custom', customPrompt: 'shorter', think: false, useCase: 'test' })
  await act(async () => { expect(await now.current.runAssistAction('custom', 'text', 'again')).toBeNull() })
  await act(async () => answer({ changed: true, suggestedContent: 'better' }))
  expect([now.current.assistRunningAction, now.current.customPromptHistory, now.current.assistResultPill?.text]).toEqual([null, [{ prompt: 'shorter' }], 'custom suggestion ready'])
  const apply = vi.fn()
  act(() => { expect(now.current.applyAssistSuggestion(apply)).toBe(true) })
  expect(apply).toHaveBeenCalledWith('better')
  act(() => { expect(now.current.applyAssistSuggestion(apply)).toBe(false) })
})

it('says what failed, also when nobody can answer', async () => {
  const now = await start()
  api.run.mockRejectedValueOnce(new Error('Too long'))
  await act(async () => { await now.current.runAssistAction('improve' as never, 'text') })
  expect(now.current.assistError).toBe('Too long')
  act(() => now.current.clearAssistState())
  expect([now.current.assistError, now.current.assistResultPill]).toEqual([null, null])
  api.resolve.mockResolvedValue(null)
  await act(async () => { await now.current.runAssistAction('improve' as never, 'text') })
  expect(now.current.assistError).toMatch(/No AI provider available/)
  expect(now.current.selectedModelOptions).toEqual([])
})
