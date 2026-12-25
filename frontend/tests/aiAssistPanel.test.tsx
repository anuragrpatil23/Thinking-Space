// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

// The AI help beside the editor, from the press to the text: what a person typed meanwhile stays.

const api = vi.hoisted(() => ({ run: vi.fn() }))
vi.mock('@/services/orchestrators/aiAssistOrch', () => ({ runAiAssistOrch: api.run }))
vi.mock('@/services/orchestrators/aiSettingsOrch', () => ({ resolveAiSelectionOrch: async () => ({ provider: 'claude', model: 'm', providers: [{ provider: 'claude', label: 'Claude', available: true, model: 'm' }] }) }))
vi.mock('@/services/orchestrators/aiAssistPromptHistoryOrch', () => ({ listAiAssistPromptHistoryOrch: async () => [], recordAiAssistPromptHistoryOrch: async () => [] }))
const { useAiAssistRuntimeBlock } = await import('@/components/lego_blocks/hooks/integrations/useAiAssistRuntimeBlock')
const { default: EditorAiPanelBlock } = await import('@/components/lego_blocks/integrations/EditorAiPanelBlock')

let type: (text: string) => void
function Editor() {
  const [text, setText] = useState('one\ntwo')
  type = setText
  const assist = useAiAssistRuntimeBlock({ scope: 'markdown_editor', useCase: 'test' })
  return (
    <>
      <output>{text}</output>
      <EditorAiPanelBlock text={text} onTextChange={setText} assist={assist} review={{ render: null } as never} disabled={false} steward={null} related={null} />
    </>
  )
}
const theText = () => document.querySelector('output')!.textContent
const suggests = (suggestedContent: string) => ({ changed: true, originalContent: 'one\ntwo', suggestedContent, provider: 'claude', model: 'm' })
const press = async (name: string | RegExp) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name })) }) }

beforeEach(() => { api.run.mockReset() })
afterEach(cleanup)

it('puts nothing typed while the AI worked away', async () => {
  render(<Editor />)
  await waitFor(() => expect(screen.getByRole('button', { name: 'Run Clarity' })).toHaveProperty('disabled', false))
  let answer: (value: unknown) => void = () => undefined
  api.run.mockReturnValueOnce(new Promise(resolve => { answer = resolve }))
  await press('Run Clarity')
  act(() => type('one\ntwo\nthree, typed meanwhile'))
  await act(async () => answer(suggests('One.\nTwo.')))
  expect(screen.getByText('You changed the text while the AI was working')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Apply suggestion' })).toBeNull()
  expect(screen.queryByRole('button', { name: /Inline apply/ })).toBeNull()
  // The text as it was again, by undo: then it fits
  act(() => type('one\ntwo'))
  await press('Apply suggestion')
  expect(theText()).toBe('One.\nTwo.')
})

const askInOwnWords = async (words: string) => {
  fireEvent.change(screen.getByPlaceholderText(/Ask AI what to change/), { target: { value: words } })
  await press('Apply')
}

it('a prompt of one’s own is put in at once: its own answer, not the suggestion that was still there', async () => {
  render(<Editor />)
  await waitFor(() => expect(screen.getByRole('button', { name: 'Run Clarity' })).toHaveProperty('disabled', false))
  api.run.mockResolvedValueOnce(suggests('clarity'))
  await press('Run Clarity')
  api.run.mockResolvedValueOnce(suggests('short'))
  await askInOwnWords('shorter')
  expect(theText()).toBe('short')
  expect(screen.queryByRole('button', { name: 'Apply suggestion' })).toBeNull()
})

it('a prompt of one’s own is shown, not put in, when the text changed meanwhile', async () => {
  render(<Editor />)
  await waitFor(() => expect(screen.getByRole('button', { name: 'Run Clarity' })).toHaveProperty('disabled', false))
  let answer: (value: unknown) => void = () => undefined
  api.run.mockReturnValueOnce(new Promise(resolve => { answer = resolve }))
  await askInOwnWords('shorter')
  act(() => type('one\ntwo\nthree, typed meanwhile'))
  await act(async () => answer(suggests('short')))
  expect(theText()).toBe('one\ntwo\nthree, typed meanwhile')
  expect(screen.getByText('You changed the text while the AI was working')).toBeTruthy()
})
