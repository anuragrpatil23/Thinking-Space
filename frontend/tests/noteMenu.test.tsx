// @vitest-environment jsdom
// The "…" of an open note: it can be renamed and deleted there, as from the file list, and "Open in Obsidian" stands
// only where the folder is an Obsidian vault. It stood everywhere, and led to an app that knew nothing of the folder.

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { onFileDeletedBlock } from '@/services/lego_blocks/units/openFilesBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

let vault = createMemoryVaultFsBlock()
vi.mock('@/services/lego_blocks/integrations/fsBlock', async (original) => ({
  ...await original<typeof import('@/services/lego_blocks/integrations/fsBlock')>(),
  getVaultFS: () => vault.fs,
}))
const { default: MarkdownDocumentBlock } = await import('@/components/lego_blocks/integrations/MarkdownDocumentBlock')

const trashed = vi.fn(async (_path: string) => null)
const opened = vi.fn()
const openedForEdit = vi.fn()

beforeEach(() => { vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }) })
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks() })

async function openMenu({ files = {}, canChange = true }: { files?: Record<string, string>; canChange?: boolean } = {}) {
  vault = createMemoryVaultFsBlock({ 'in/a.md': '# Shed\n', ...files })
  if (canChange) {
    vault.fs.rename = async (from, to) => { await vault.fs.write(to, await vault.fs.read(from)); await vault.fs.delete(from) }
    vault.fs.trash = trashed as never
  }
  render(<MemoryRouter><MarkdownDocumentBlock path="in/a.md" active onOpenPath={opened} onOpenPathForEdit={openedForEdit} /></MemoryRouter>)
  await screen.findByText('Shed')
  await act(async () => { await new Promise((done) => setTimeout(done, 30)) })
  screen.getByRole('button', { name: 'More actions' }).focus()
  fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
}

it('offers Obsidian only in an Obsidian vault', async () => {
  await openMenu()
  expect(screen.getByText('Copy relative path')).toBeTruthy()
  expect(screen.queryByText('Open in Obsidian')).toBeNull()
  cleanup()
  await openMenu({ files: { '.obsidian/app.json': '{}' } })
  expect(screen.getByText('Open in Obsidian')).toBeTruthy()
})

it('renames the note while it is read, and goes on reading it', async () => {
  await openMenu()
  fireEvent.click(screen.getByText('Rename'))
  const field = await screen.findByLabelText<HTMLInputElement>('File name')
  // The menu gives the focus back to its button as it closes; the field must have it after that
  await act(async () => { await new Promise((done) => setTimeout(done, 60)) })
  expect(document.activeElement).toBe(field)
  expect(field.value).toBe('a.md')
  fireEvent.change(field, { target: { value: 'b.md' } })
  fireEvent.keyDown(field, { key: 'Enter' })
  await waitFor(() => expect(opened).toHaveBeenCalledWith('in/b.md'))
  expect(openedForEdit).not.toHaveBeenCalled()
  expect(await vault.fs.exists('in/a.md')).toBe(false)
})

it('asks before it deletes, and what is open hears of it', async () => {
  const heard = vi.fn()
  const stop = onFileDeletedBlock(heard)
  await openMenu()
  fireEvent.click(screen.getByText('Delete'))
  fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull())
  expect(trashed).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
  fireEvent.click(screen.getByText('Delete'))
  fireEvent.click(await screen.findByRole('button', { name: /^Move to/ }))
  await waitFor(() => expect(heard).toHaveBeenCalledWith('in/a.md'))
  expect(trashed).toHaveBeenCalledWith('in/a.md')
  stop()
})

it('leaves both out where they cannot be done', async () => {
  await openMenu({ canChange: false })
  expect(screen.queryByText('Rename')).toBeNull()
  expect(screen.queryByText('Delete')).toBeNull()
})
