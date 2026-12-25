// @vitest-environment jsdom
import { toTabDayBlock } from '@/kit/UIKit'
import { act, cleanup, configure, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import KeepViewBlock from '@/personal_extension/reference-tabs/starter-kit-gallery/KeepViewBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

// The kit's text field is the live editor, which needs a real page to type in: a plain one stands in.
vi.mock('@/kit/UIKit', async original => ({
  ...await original<object>(),
  TextFieldBlock: ({ label, value, onChange, onEnter }: { label: string; value: string; onChange: (next: string) => void; onEnter: () => void }) => (
    <input aria-label={label} value={value} onChange={event => onChange(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') onEnter() }} />
  ),
}))

// Drawing the whole kit can take longer than a second on a busy Mac.
configure({ asyncUtilTimeout: 10_000 })

const FOLDER = 'personal-tabs/starter-kit-gallery'
let vault: ReturnType<typeof createMemoryVaultFsBlock>
beforeEach(() => {
  vault = createMemoryVaultFsBlock()
  setVaultFSInstance(vault.fs)
})
afterEach(() => {
  cleanup()
  resetVaultFSInstance()
})

const file = (name: string, text: string) => ({ name, size: text.length, arrayBuffer: async () => new TextEncoder().encode(text).buffer })

it('keeps what arrives, tells two that say the same, and files one away whole', async () => {
  const { container } = render(<KeepViewBlock />)
  await screen.findByText('Nothing waiting')
  const picker = container.querySelector('input[type=file]') as HTMLInputElement
  await act(async () => { fireEvent.change(picker, { target: { files: [file('a-ferry.txt', 'Ferry, 12.50'), file('b-copy.txt', 'Ferry, 12.50')] } }) })
  expect(await screen.findByText('The same as a-ferry.txt')).toBeTruthy()

  await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: 'Peek' })[0]) })
  expect(await screen.findByText('Ferry, 12.50')).toBeTruthy()

  await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: 'File' })[0]) })
  const month = toTabDayBlock().slice(0, 7)
  expect(await screen.findByText(`Filed, by month: ${month}.`)).toBeTruthy()
  expect(await vault.fs.exists(`${FOLDER}/filed/${month}/a-ferry.txt`)).toBe(true)
  expect(await vault.fs.exists(`${FOLDER}/inbox/a-ferry.txt`)).toBe(false)
})

it('adds a thought to the journal and leaves the earlier one', async () => {
  render(<KeepViewBlock />)
  const today = screen.getByRole('textbox', { name: 'Today' })
  for (const thought of ['Kept for the refund', 'The refund came']) {
    fireEvent.change(today, { target: { value: thought } })
    await act(async () => { fireEvent.keyDown(today, { key: 'Enter' }) })
    expect(await screen.findByText(thought)).toBeTruthy()
  }
  expect(screen.getByText('Kept for the refund')).toBeTruthy()
})
