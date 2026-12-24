// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ConnectionKeySheetBlock } from '@/components/lego_blocks/integrations/ConnectionKeySheetBlock'

// A connection's key: typed, tried before it is kept, tested, replaced and removed. Only its last characters come back.

const notice = vi.hoisted(() => vi.fn())
vi.mock('@/services/lego_blocks/units/tabNoticeBlock', () => ({ showTabNoticeBlock: notice }))
type Props = ComponentProps<typeof ConnectionKeySheetBlock>
const given = { saveAndTest: vi.fn(), test: vi.fn(), remove: vi.fn(), onClose: vi.fn() }
const show = (over: Partial<Props> = {}) => render(
  <ConnectionKeySheetBlock mark="openai" name="OpenAI" status="saved" savedHint={null} placeholder="sk-…" whereToGet="Make one there." removeWarning="It stops." savedNotice="Key saved." keptWhere="this Mac" keptHow="locked" testedId="x"
    shapeCheck={key => ({ ok: key.startsWith('sk-'), text: key.startsWith('sk-') ? 'Looks right.' : 'Looks odd.' })} {...given} {...over} />)
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const type = (value: string) => fireEvent.change(screen.getByLabelText('API key'), { target: { value } })
const isOff = (name: string) => screen.getByRole('button', { name }).hasAttribute('disabled')

beforeEach(() => { localStorage.clear(); vi.resetAllMocks() })
afterEach(cleanup)

it('keeps a refused key in the field, says why, and closes on one that works', async () => {
  show()
  expect([screen.getByText('Make one there.') !== null, isOff('Save')]).toEqual([true, true])
  type('abc')
  expect(screen.getByText('Looks odd.')).toBeTruthy()
  given.saveAndTest.mockResolvedValueOnce({ ok: false, message: 'Refused.' }).mockResolvedValueOnce({ ok: true })
  press('Save')
  expect(screen.getByText('Testing with OpenAI…')).toBeTruthy()
  await screen.findByText('Refused.')
  expect([(screen.getByLabelText('API key') as HTMLInputElement).value, given.onClose.mock.calls.length]).toEqual(['abc', 0])
  type(' sk-1 ')
  expect(screen.queryByText('Refused.')).toBeNull()
  press('Save')
  await waitFor(() => expect(given.onClose).toHaveBeenCalledTimes(1))
  expect(given.saveAndTest).toHaveBeenLastCalledWith('sk-1')
  expect(notice).toHaveBeenCalledWith({ text: 'Key saved.' })
})

it('saves without a key only where none is needed', async () => {
  given.saveAndTest.mockRejectedValue(new Error('No server'))
  show({ keyOptional: true })
  press('Save')
  await screen.findByText('No server')
  expect(given.saveAndTest).toHaveBeenCalledWith('')
})

it('tests the saved one, and goes back from replacing it', async () => {
  show({ savedHint: '7Qa2', facts: [['Model', 'big']] })
  expect([screen.getByText('…7Qa2'), screen.getByText('big'), screen.getByText('On this Mac only, locked')].length).toBe(3)
  expect(screen.queryByText('Last tested')).toBeNull()
  given.test.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, message: 'Asleep.' })
  press('Test')
  await screen.findByText('OpenAI answered.')
  expect(screen.getByText('Last tested')).toBeTruthy()
  press('Test')
  await screen.findByText('Asleep.')
  press('Replace')
  expect(screen.getByPlaceholderText('Paste a new key to replace …7Qa2')).toBeTruthy()
  type('typed')
  press('Cancel')
  expect(screen.queryByText('Asleep.')).toBeNull()
  press('Replace')
  expect((screen.getByLabelText('API key') as HTMLInputElement).value).toBe('')
  expect(given.onClose).not.toHaveBeenCalled()
})

it('asks before removing, and stays open when that fails', async () => {
  show({ savedHint: '7Qa2' })
  press('Remove key…')
  expect(screen.getByText('It stops.')).toBeTruthy()
  given.remove.mockRejectedValueOnce(new Error('locked out')).mockResolvedValueOnce(undefined)
  press('Remove key')
  await screen.findByText('Not removed: locked out')
  expect(given.onClose).not.toHaveBeenCalled()
  press('Remove key')
  await waitFor(() => expect(notice).toHaveBeenCalledWith({ text: 'OpenAI removed.' }))
  expect(given.onClose).toHaveBeenCalledTimes(1)
})
