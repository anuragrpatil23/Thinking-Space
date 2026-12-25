// @vitest-environment jsdom
// Today's note, as the iPhone's Home shows it and New Note opens it: one source, the day's first thought.
import 'fake-indexeddb/auto'
// Loaded with the file, where no time limit applies; the import below then returns at once.
import '@/components/orchestrators/useNoteComposerOrch'
import '@/components/lego_blocks/integrations/HomeTodayCardBlock'

import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

let vault = createMemoryVaultFsBlock()
vi.mock('@/services/lego_blocks/integrations/fsBlock', async (original) => ({
  ...await original<typeof import('@/services/lego_blocks/integrations/fsBlock')>(),
  getVaultFS: () => vault.fs,
}))
const { useNoteComposerOrch } = await import('@/components/orchestrators/useNoteComposerOrch')
const { default: HomeTodayCardBlock } = await import('@/components/lego_blocks/integrations/HomeTodayCardBlock')
const { tellFileSavedBlock } = await import('@/services/lego_blocks/units/openFilesBlock')
const { notifyVaultIndexChangedBlock } = await import('@/services/lego_blocks/units/vaultIndexChangedBlock')

const TODAY = 'thoughts/2026-12-17.md'
const NOBODY_YET = 'Write today\u2019s first line'

function setVault(files: Record<string, string>) {
  vault = createMemoryVaultFsBlock({ 'old/x.md': 'x', ...files })
  vault.fs.create = async (path, data) => {
    if (vault.files.has(path)) throw new Error(`File already exists: ${path}`)
    await vault.fs.write(path, data)
  }
  const { list } = vault.fs
  vault.fs.list = async folder => (folder === '' ? { files: [], folders: ['old', 'thoughts'] } : list(folder))
}
async function settle(ms = 4000) {
  for (let at = 0; at < ms; at += 500) await act(async () => { await vi.advanceTimersByTimeAsync(500) })
}
const onRead = vi.fn()
const onWrite = vi.fn()
const card = () => render(<HomeTodayCardBlock theme={{} as never} onRead={onRead} onWrite={onWrite} />)

beforeEach(() => {
  localStorage.clear()
  onRead.mockClear()
  onWrite.mockClear()
  vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2026-12-17T12:00:00') })
})
afterEach(() => { cleanup(); vi.useRealTimers() })

it('the card says the first words of the note, without its properties and marks; a touch reads it, the button writes', async () => {
  setVault({ [TODAY]: '---\ntitle: a\n---\n# Moon\n\n- The **half** moon\n' })
  card()
  fireEvent.click(await screen.findByText('The half moon'))
  expect(onRead).toHaveBeenCalledWith(TODAY)
  fireEvent.click(screen.getByLabelText('Write in today\u2019s note'))
  expect(onWrite).toHaveBeenCalledTimes(1)
})

it.each([['no note', {}], ['a note with nothing in it', { [TODAY]: '---\ntitle: a\n---\n\n' }]])('%s: the card asks for the first line, and a touch begins it', async (_what, files) => {
  setVault(files as Record<string, string>)
  card()
  fireEvent.click(await screen.findByText(NOBODY_YET))
  expect(onRead).not.toHaveBeenCalled()
  expect(onWrite).toHaveBeenCalledTimes(1)
})

it('a note that cannot be read is never said to be missing', async () => {
  setVault({ [TODAY]: 'words' })
  vault.fs.read = async () => { throw new Error('not downloaded') }
  card()
  await screen.findByText('Open today\u2019s note')
})

it('the line follows the file, saved here or brought by a sync', async () => {
  setVault({})
  card()
  await screen.findByText(NOBODY_YET)
  vault.files.set(TODAY, 'First')
  act(() => tellFileSavedBlock(TODAY))
  await settle(500)
  await screen.findByText('First')
  vault.files.set(TODAY, 'Second')
  act(() => notifyVaultIndexChangedBlock())
  await screen.findByText('Second')
})

it('after midnight a touch does not open yesterday\'s note, and coming back to the app shows the new day', async () => {
  setVault({ [TODAY]: 'Yesterday\'s words' })
  card()
  const line = await screen.findByText('Yesterday\'s words')
  vi.setSystemTime(new Date('2026-12-18T00:10:00'))
  fireEvent.click(line)
  expect(onRead).not.toHaveBeenCalled()
  expect(onWrite).toHaveBeenCalledTimes(1)
  act(() => { document.dispatchEvent(new Event('visibilitychange')) })
  await settle(500)
  await screen.findByText(NOBODY_YET)
})

async function composer(files: Record<string, string> = {}) {
  setVault(files)
  const view = renderHook(() => useNoteComposerOrch())
  await waitFor(() => expect(view.result.current.readyForTyping).toBe(true))
  return view
}

it('New Note goes from another note to today\'s, with what was typed in the other one saved', async () => {
  const { result } = await composer({ [TODAY]: 'The half moon' })
  await act(async () => { await result.current.startNewNote('old') })
  await settle()
  act(() => result.current.setEditorBody('about the beans'))
  await act(async () => { await result.current.openTodaysNote() })
  await settle()
  expect(result.current.targetPath).toBe(TODAY)
  expect(result.current.editorBody.trim()).toBe('The half moon')
  expect(vault.files.get('old/2026-12-17.md')).toContain('about the beans')
  expect(vault.files.get(TODAY)).toBe('The half moon')
  // Asked for again, it stays with what is typed in it
  act(() => result.current.setEditorBody('The half moon rose'))
  await act(async () => { await result.current.openTodaysNote() })
  expect(result.current.editorBody).toBe('The half moon rose')
  await settle()
  expect(vault.files.get(TODAY)).toContain('rose')
})

it('left open past midnight, New Note begins the new day\'s note', async () => {
  const { result } = await composer({ [TODAY]: 'The half moon' })
  vi.setSystemTime(new Date('2026-12-18T00:10:00'))
  await act(async () => { await result.current.openTodaysNote() })
  await settle()
  expect(result.current.targetPath).toBe('thoughts/2026-12-18.md')
  act(() => result.current.setEditorBody('A new day'))
  await settle()
  expect(vault.files.get('thoughts/2026-12-18.md')).toContain('A new day')
  expect(vault.files.get(TODAY)).toBe('The half moon')
})

it('words typed while New Note looks for a free name are saved before the page is cleared', async () => {
  const { result } = await composer({ [TODAY]: 'The half moon' })
  const { list } = vault.fs
  let answer = () => {}
  let isAsked = false
  const slow = new Promise<void>(resolve => { answer = resolve })
  const slowly = <A extends unknown[], R>(call: (...args: A) => Promise<R>) => async (...args: A) => { isAsked = true; await slow; return call(...args) }
  vault.fs.list = slowly(list)
  vault.fs.exists = slowly(vault.fs.exists.bind(vault.fs))
  if (vault.fs.stat) vault.fs.stat = slowly(vault.fs.stat.bind(vault.fs))
  let going: Promise<void> | void
  act(() => { going = result.current.startNewNote() })
  await act(async () => { await vi.advanceTimersByTimeAsync(10) })
  expect(isAsked).toBe(true)
  act(() => result.current.setEditorBody('The half moon rose'))
  answer()
  await act(async () => { await going })
  await settle()
  expect(vault.files.get(TODAY)).toContain('rose')
  expect(result.current.targetPath).not.toBe(TODAY)
  expect(result.current.editorBody.trim()).toBe('')
})
