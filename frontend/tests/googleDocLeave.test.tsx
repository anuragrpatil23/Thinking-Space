// @vitest-environment jsdom
// A Google Doc file whose settings are changed and not saved yet. docs/contracts/DURABILITY.md.

import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

vi.mock('@/components/lego_blocks/units/ui/InlineEditorBlock', async (original) => ({
  ...await original<object>(),
  InlineEditorBlock: ({ value, onChange, placeholder }: { value: string; onChange: (next: string) => void; placeholder: string }) => (
    <input value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
  ),
}))

const { default: GoogleDocDocumentBlock } = await import('@/components/lego_blocks/integrations/GoogleDocDocumentBlock')
const { useGoogleDocFileBlock } = await import('@/components/lego_blocks/hooks/shared/useGoogleDocFileBlock')
const PATH = 'docs/a.gdoc'
let vault: ReturnType<typeof createMemoryVaultFsBlock>
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 50)) })
const inFile = async () => new TextDecoder().decode(await vault.fs.readBytes(PATH))
const type = (text: string) => act(() => { fireEvent.change(screen.getByPlaceholderText('1AbCdEf...'), { target: { value: text } }) })
const press = (name: string) => act(() => { fireEvent.click(screen.getByRole('button', { name })) })

async function open(onClose = () => {}) {
  const view = render(<GoogleDocDocumentBlock path={PATH} initialMode="edit" showCloseButton onClose={onClose} />)
  await settle()
  press('Settings')
  type('typed')
  return view
}

beforeEach(() => {
  localStorage.clear()
  resetVaultFSInstance()
  vault = createMemoryVaultFsBlock({ [PATH]: '{"fileId":"old"}' })
  setVaultFSInstance(vault.fs)
})
afterEach(() => { cleanup(); resetVaultFSInstance() })

it('is saved by the close button', async () => {
  const onClose = vi.fn()
  await open(onClose)
  press('Close')
  await waitFor(() => expect(onClose).toHaveBeenCalled())
  expect(await inFile()).toContain('typed')
})

it('stays open when it cannot be saved', async () => {
  const onClose = vi.fn()
  await open(onClose)
  vault.fs.writeBytes = async () => { throw new Error('disk full') }
  press('Close')
  await waitFor(() => screen.getByText('disk full'))
  await settle()
  expect(onClose).not.toHaveBeenCalled()
})

it('closes without a save after Cancel', async () => {
  const onClose = vi.fn()
  await open(onClose)
  press('Cancel')
  press('Close')
  await waitFor(() => expect(onClose).toHaveBeenCalled())
  cleanup()
  await settle()
  expect(await inFile()).toBe('{"fileId":"old"}')
})

it('is saved when another page takes its place', async () => {
  const view = await open()
  view.unmount()
  await waitFor(async () => expect(await inFile()).toContain('typed'))
})

it('is kept as a draft when it cannot be saved on the way out', async () => {
  const view = await open()
  vault.fs.writeBytes = async () => { throw new Error('disk full') }
  view.unmount()
  await settle()
  expect(Object.values({ ...localStorage }).join('')).toContain('typed')
})

it('keeps what is typed during a save', async () => {
  await open()
  const write = vault.fs.writeBytes!
  let land = () => {}
  vault.fs.writeBytes = async (path, bytes) => { await new Promise<void>(resolve => { land = resolve }); await write(path, bytes) }
  press('Save')
  await settle()
  type('typed later')
  vault.fs.writeBytes = write
  land()
  await settle()
  expect(screen.getByDisplayValue('typed later')).toBeTruthy()
})

it('closed while a save runs, the later words are saved after it, and nothing says they were not', async () => {
  const view = await open()
  const write = vault.fs.writeBytes!
  let land = () => {}
  vault.fs.writeBytes = async (path, bytes, options) => { await new Promise<void>(resolve => { land = resolve }); await write(path, bytes, options) }
  press('Save')
  await settle()
  type('typed later')
  view.unmount()
  vault.fs.writeBytes = write
  land()
  await waitFor(async () => expect(await inFile()).toContain('typed later'))
  await settle()
  expect(Object.values({ ...localStorage }).join('')).not.toContain('typed')
})

it('a page that comes to it at once shows the last words of the one that went', async () => {
  const view = await open()
  const write = vault.fs.writeBytes!
  vault.fs.writeBytes = async (path, bytes, options) => { await new Promise(resolve => setTimeout(resolve, 30)); await write(path, bytes, options) }
  view.unmount()
  render(<GoogleDocDocumentBlock path={PATH} initialMode="edit" />)
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 150)) })
  press('Settings')
  expect(screen.getByDisplayValue('typed')).toBeTruthy()
})

it('shows what another page saved in it', async () => {
  const other = renderHook(() => useGoogleDocFileBlock({ path: PATH, initialMode: 'view' }))
  await open()
  press('Save')
  await waitFor(() => expect(other.result.current.shown?.descriptor.fileId).toBe('typed'), { timeout: 2000 })
})
