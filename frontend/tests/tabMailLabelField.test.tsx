// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mail = vi.hoisted(() => ({ here: true, saved: true, labels: ['Statements', 'Travel'] as string[] | Error }))
vi.mock('@/services/orchestrators/tabMailOrch', () => ({
  canUseTabMailOrch: () => mail.here,
  readTabMailStatusOrch: async () => ({ saved: mail.saved, address: '', host: '' }),
  listTabMailLabelsOrch: async () => { if (mail.labels instanceof Error) throw mail.labels; return mail.labels },
}))

import { TabMailLabelFieldBlock } from '@/components/lego_blocks/integrations/TabMailLabelFieldBlock'

const show = (value: string, onChange = vi.fn()) => { render(<TabMailLabelFieldBlock tab="made-up" label="Bring in mail from" value={value} onChange={onChange} />); return onChange }
const offered = () => screen.getAllByRole('option', { hidden: true }).filter(option => !(option as HTMLOptionElement).disabled).map(option => option.textContent)

beforeEach(() => { Object.assign(mail, { here: true, saved: true, labels: ['Statements', 'Travel'] }) })
afterEach(cleanup)

describe('picking a mail label', () => {
  it('offers the person\'s own labels', async () => {
    const picked = show('')
    await waitFor(() => expect(offered()).toEqual(['Statements', 'Travel']))
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Travel' } })
    expect(picked).toHaveBeenCalledWith('Travel')
  })
  it('keeps what was picked when that label is gone', async () => {
    show('Old one')
    await waitFor(() => expect(offered()).toEqual(['Old one', 'Statements', 'Travel']))
    expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('Old one')
  })
  it('says why there is nothing to pick', async () => {
    mail.saved = false
    show('Travel')
    await screen.findByText('Sign in to your mail in Settings, Accounts.')
    expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('Travel')
    cleanup()
    mail.saved = true
    mail.labels = new Error('The mail server did not answer.')
    show('')
    await screen.findByText('Your labels could not be read. The mail server did not answer.')
  })
})
