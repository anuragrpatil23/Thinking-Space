// @vitest-environment jsdom
// New Note when the page is drawn late, as on a Mac with its hands full: act() draws it only at its end.
// See docs/contracts/DURABILITY.md.

import 'fake-indexeddb/auto'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it } from 'vitest'

import { useNoteComposerOrch } from '@/components/orchestrators/useNoteComposerOrch'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { lastWordsAreInBlock, lastWordsOnTheirWayBlock, tellFileMovedBlock } from '@/services/lego_blocks/units/openFilesBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

let vault: ReturnType<typeof createMemoryVaultFsBlock>
const later = (ms: number) => new Promise(done => setTimeout(done, ms))
beforeEach(() => { localStorage.clear(); vault = createMemoryVaultFsBlock(); setVaultFSInstance(vault.fs) })
afterEach(async () => { cleanup(); await act(() => later(50)); resetVaultFSInstance() })

it('the first words of a new note do not go into the note before it', async () => {
  const { result } = renderHook(() => useNoteComposerOrch(), { wrapper: MemoryRouter })
  await waitFor(() => expect(result.current.readyForTyping).toBe(true))
  act(() => result.current.setEditorBody('an hour of thought'))
  await act(() => result.current.save())
  const before = result.current.targetPath!
  expect(vault.files.get(before)).toContain('an hour of thought')
  await act(async () => {
    await result.current.startNewNote()
    result.current.setEditorBody('next')
    await result.current.save()
  })
  await act(() => later(1800))
  expect(result.current.targetPath).not.toBe(before)
  expect(vault.files.get(before)).toContain('an hour of thought')
  expect(vault.files.get(before)).not.toContain('next')
  await waitFor(() => expect(vault.files.get(result.current.targetPath!)).toContain('next'), { timeout: 4000 })
})

it('another writer’s words stay, also when the page is left before it is drawn with them', async () => {
  const { result, unmount } = renderHook(() => useNoteComposerOrch(), { wrapper: MemoryRouter })
  await waitFor(() => expect(result.current.readyForTyping).toBe(true))
  act(() => result.current.setEditorBody('mine'))
  await act(() => result.current.save())
  const path = result.current.targetPath!
  await act(async () => {
    await vault.fs.write(path, `${vault.files.get(path)!}\ntheirs`)
    result.current.setEditorBody('mine, and more')
    await result.current.save()
    await result.current.save()
  })
  unmount()
  await later(300)
  expect(vault.files.get(path)).toMatch(/^---\nuuid/)
  expect(vault.files.get(path)).toContain('theirs')
  expect(vault.files.get(path)).toContain('and more')
})

it('New note pressed as the first note is being read leaves a note that is saved', async () => {
  const { result } = renderHook(() => useNoteComposerOrch(), { wrapper: MemoryRouter })
  await act(async () => { await later(30); await result.current.startNewNote() })
  act(() => result.current.setEditorBody('words'))
  await waitFor(() => expect([...vault.files].filter(([path]) => path.startsWith('thoughts/')).map(([, text]) => text).join()).toContain('words'), { timeout: 4000 })
})

it('a word typed as a save ends stays in the editor when the page is drawn', async () => {
  const { result } = renderHook(() => useNoteComposerOrch(), { wrapper: MemoryRouter })
  await waitFor(() => expect(result.current.readyForTyping).toBe(true))
  act(() => result.current.setEditorBody('one'))
  await act(async () => {
    await result.current.save()
    result.current.setEditorBody('one two', () => 'one')
  })
  // What the editor takes in at this new turn
  expect(result.current.editorBody.trim()).toBe('one two')
})

it('New Note shows what the page before it had still to save', async () => {
  const first = renderHook(() => useNoteComposerOrch(), { wrapper: MemoryRouter })
  await waitFor(() => expect(first.result.current.readyForTyping).toBe(true))
  const { create } = vault.fs
  vault.fs.create = async (path, data) => { await later(200); await create.call(vault.fs, path, data) }
  act(() => first.result.current.setEditorBody('last words'))
  first.unmount()
  const { result } = renderHook(() => useNoteComposerOrch(), { wrapper: MemoryRouter })
  await waitFor(() => expect(result.current.editorBody.trim()).toBe('last words'), { timeout: 3000 })
})

it('a file renamed in the moment it is read leaves a note that is saved', async () => {
  const { exists } = vault.fs
  let isGone = false
  // There when it was asked for, and gone when it is read
  vault.fs.exists = async (path) => { if (/^thoughts\/.*\.md$/.test(path) && !isGone) { isGone = true; return true } return exists.call(vault.fs, path) }
  const { result } = renderHook(() => useNoteComposerOrch(), { wrapper: MemoryRouter })
  await waitFor(() => expect(result.current.loadingTargetContent).toBe(false))
  act(() => result.current.setEditorBody('words'))
  await waitFor(() => expect(vault.files.get(result.current.targetPath!)).toContain('words'), { timeout: 4000 })
})

it('a note renamed just as it was to be saved is saved at its new place', async () => {
  const { result } = renderHook(() => useNoteComposerOrch(), { wrapper: MemoryRouter })
  await waitFor(() => expect(result.current.readyForTyping).toBe(true))
  act(() => result.current.setEditorBody('one'))
  await act(() => result.current.save())
  const from = result.current.targetPath!
  act(() => result.current.setEditorBody('one two'))
  await act(async () => {
    await later(1000)
    const text = vault.files.get(from)!
    vault.files.delete(from)
    vault.files.set('thoughts/named.md', text)
    tellFileMovedBlock(from, 'thoughts/named.md')
    await later(500)
  })
  await waitFor(() => expect(vault.files.get('thoughts/named.md')).toContain('one two'), { timeout: 3000 })
}, 10_000)

it('a page waits for the last words of every page that was left, not only the newest', async () => {
  let land = () => {}
  lastWordsOnTheirWayBlock('a.md', new Promise<void>(done => { land = done }))
  lastWordsOnTheirWayBlock('a.md', Promise.resolve())
  let isIn = false
  const waited = lastWordsAreInBlock('a.md').then(() => { isIn = true })
  await later(20)
  expect(isIn).toBe(false)
  land()
  await waited
})

it('follows a note that is renamed while it is being read', async () => {
  const { result } = renderHook(() => useNoteComposerOrch(), { wrapper: MemoryRouter })
  const from = result.current.targetPath!
  vault.files.set(from, 'there already')
  const { read } = vault.fs
  vault.fs.read = async (path) => { const text = await read(path); await later(100); return text }
  await act(() => later(20))
  act(() => {
    vault.files.delete(from)
    vault.files.set('thoughts/named.md', 'there already')
    tellFileMovedBlock(from, 'thoughts/named.md')
  })
  await waitFor(() => expect(result.current.readyForTyping).toBe(true))
  expect(result.current.targetPath).toBe('thoughts/named.md')
  expect(result.current.editorBody).toBe('there already')
})
