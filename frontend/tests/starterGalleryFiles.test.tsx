// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import FilesViewBlock from '@/personal_extension/reference-tabs/starter-kit-gallery/FilesViewBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

vi.mock('@/components/kit', async original => ({ ...await original<object>(), useOpenVaultFileBlock: () => () => {} }))

const NOTE = 'personal-tabs/starter-kit-gallery/packing-list.md'
let vault: ReturnType<typeof createMemoryVaultFsBlock>
beforeEach(() => {
  vault = createMemoryVaultFsBlock()
  setVaultFSInstance(vault.fs)
})
afterEach(() => {
  cleanup()
  resetVaultFSInstance()
})

it('makes the note, and asks when it changed while something was typed', async () => {
  render(<FilesViewBlock />)
  await act(async () => { fireEvent.click(await screen.findByRole('button', { name: 'Make the note' })) })
  const field = await screen.findByLabelText('The whole file')
  expect(await screen.findByText('Trip: The coast')).toBeTruthy()
  expect(await screen.findByText('packing-list.md')).toBeTruthy()

  fireEvent.change(field, { target: { value: 'Tent and boots\n' } })
  await vault.fs.write(NOTE, 'Changed on the phone\n')
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save' })) })
  expect(await screen.findByText('Changed on the phone')).toBeTruthy()
  expect(vault.files.get(NOTE)).toBe('Changed on the phone\n')
  expect((field as HTMLTextAreaElement).value).toBe('Tent and boots\n')

  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save mine instead' })) })
  expect(vault.files.get(NOTE)).toBe('Tent and boots\n')
  expect(screen.queryByText('Changed on the phone')).toBeNull()
})
