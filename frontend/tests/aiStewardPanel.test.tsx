// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

// AI Steward: a proposal is asked for, edited, then accepted or rejected.

const steward = vi.hoisted(() => ({ generate: vi.fn(), apply: vi.fn(), exists: true }))
vi.mock('@/services/orchestrators/stewardMetadataOrch', () => ({ generateStewardMetadataSuggestionForFileOrch: steward.generate, applyStewardMetadataToFileOrch: steward.apply }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', async (original) => ({ ...await original<object>(), getVaultFS: () => ({ exists: async () => steward.exists }) }))
// The app's fields are the editor, which jsdom cannot type into
vi.mock('@/components/lego_blocks/units/ui/FieldsBlock', async (original) => {
  const Field = ({ label, value, onChange }: { label: string; value: string; onChange: (next: string) => void }) => <input aria-label={label} value={value} onChange={event => onChange(event.target.value)} />
  return { ...await original<object>(), TextFieldBlock: Field, TextAreaFieldBlock: Field }
})
const { default: AiStewardPanelBlock } = await import('@/components/lego_blocks/integrations/AiStewardPanelBlock')

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const propose = async () => { fireEvent.click(await screen.findByRole('button', { name: 'Purpose for This File' })); await screen.findByText('Purpose proposal') }
const suggestion = { summary: 'About roses', tags: ['garden'], rationale: 'It names them', usedAi: false }

afterEach(() => { cleanup(); vi.resetAllMocks(); steward.exists = true })

it('applies what was edited', async () => {
  steward.generate.mockResolvedValue(suggestion)
  render(<AiStewardPanelBlock filePath="garden/roses.md" />)
  await propose()
  expect(screen.getByText(/from heuristics/)).toBeTruthy()
  press('Edit')
  type('Summary', '  Red roses ')
  type('Tags (comma separated)', 'garden, red')
  type('Suggested epic key', 'beds')
  press('Normalize Fields')
  press('Done')
  expect(screen.getByText('Red roses')).toBeTruthy()
  press('Accept')
  await screen.findByText('Applied purpose proposal.')
  expect(steward.apply).toHaveBeenCalledWith({ filePath: 'garden/roses.md', summary: 'Red roses', tags: ['garden', 'red'], suggestedEpicKey: 'beds', suggestedIdeaKey: undefined })
  expect(screen.queryByText('Purpose proposal')).toBeNull()
})

it('hands the proposal to its host, lets go of a rejected one, and says what failed', async () => {
  steward.generate.mockResolvedValue(suggestion)
  const onApply = vi.fn().mockRejectedValue(new Error('No room'))
  render(<AiStewardPanelBlock filePath="garden/roses.md" onApplySuggestion={onApply} />)
  await propose()
  press('Accept')
  await screen.findByText('No room')
  await waitFor(() => expect(screen.getByRole('button', { name: 'Reject' }).hasAttribute('disabled')).toBe(false))
  press('Reject')
  expect(screen.getByText('Rejected purpose proposal.')).toBeTruthy()
  expect(steward.apply).not.toHaveBeenCalled()
})

it('is not offered for a file that is not there', async () => {
  steward.exists = false
  render(<AiStewardPanelBlock filePath="gone.md" />)
  await screen.findByText(/hidden for raw content/)
})

it('a proposal that comes after another note was opened is not shown on that note', async () => {
  let answer: (value: unknown) => void = () => undefined
  steward.generate.mockReturnValueOnce(new Promise(resolve => { answer = resolve }))
  const { rerender } = render(<AiStewardPanelBlock filePath="garden/roses.md" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Purpose for This File' }))
  rerender(<AiStewardPanelBlock filePath="taxes.md" />)
  await screen.findByRole('button', { name: 'Purpose for This File' })
  await act(async () => answer(suggestion))
  expect(screen.queryByText('Purpose proposal')).toBeNull()
  // The note that is open now is asked about as usual
  steward.generate.mockResolvedValueOnce({ ...suggestion, summary: 'About taxes' })
  await propose()
  expect(screen.getByText('About taxes')).toBeTruthy()
})

it('says that it is a guess, and why, when the AI could not be used', async () => {
  steward.generate.mockResolvedValue({ ...suggestion, aiProblem: '401 invalid x-api-key' })
  render(<AiStewardPanelBlock filePath="garden/roses.md" />)
  await propose()
  expect(screen.getByText(/guess from the file.*401 invalid x-api-key/)).toBeTruthy()
})
