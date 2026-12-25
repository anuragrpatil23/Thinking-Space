// @vitest-environment jsdom
// The note New Note puts aside while To Do has the page: what becomes of it meanwhile. docs/contracts/DURABILITY.md.
import 'fake-indexeddb/auto'
import '@/components/orchestrators/useNoteComposerOrch'

import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

let vault = createMemoryVaultFsBlock()
vi.mock('@/services/lego_blocks/integrations/fsBlock', async original => ({
  ...await original<typeof import('@/services/lego_blocks/integrations/fsBlock')>(),
  getVaultFS: () => vault.fs,
}))
const { useNoteComposerOrch } = await import('@/components/orchestrators/useNoteComposerOrch')
const { tellFileMovedBlock, deleteOpenFilesBlock } = await import('@/services/lego_blocks/units/openFilesBlock')

const NOTE = 'thoughts/2026-12-17.md'
const notes = () => [...vault.files.keys()].filter(path => !path.startsWith('.thinking-space/')).sort()
async function settle(ms = 4000) {
  for (let at = 0; at < ms; at += 500) await act(async () => { await vi.advanceTimersByTimeAsync(500) })
}
async function open(text: string) {
  vault = createMemoryVaultFsBlock()
  const view = renderHook(() => useNoteComposerOrch())
  await waitFor(() => expect(view.result.current.readyForTyping).toBe(true))
  act(() => view.result.current.setEditorBody(text))
  return view.result
}
const kind = (page: Awaited<ReturnType<typeof open>>, next: 'todo' | 'thought' | 'meeting') => act(async () => { await page.current.chooseNoteKind(next) })

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2026-12-17T12:00:00') })
})
afterEach(() => { cleanup(); vi.useRealTimers() })

it('the last words before To Do are saved in their own note, and do not go to that of another type', async () => {
  const page = await open('the beans')
  await settle()
  act(() => page.current.setEditorBody('the beans\nand peas'))
  await kind(page, 'todo')
  await kind(page, 'meeting')
  await settle()
  expect(page.current.editorBody).toBe('')
  expect(notes()).toEqual([NOTE])
  expect(vault.files.get(NOTE)).toContain('and peas')
})

it('renamed meanwhile, it is the same note, and typing on makes no second one', async () => {
  const page = await open('the beans')
  await settle()
  await kind(page, 'todo')
  vault.files.set('thoughts/beans.md', vault.files.get(NOTE)!)
  vault.files.delete(NOTE)
  act(() => tellFileMovedBlock(NOTE, 'thoughts/beans.md'))
  await kind(page, 'thought')
  await settle()
  act(() => page.current.setEditorBody('the beans\nand peas'))
  await settle()
  expect(notes()).toEqual(['thoughts/beans.md'])
  expect(vault.files.get('thoughts/beans.md')).toContain('and peas')
})

it('deleted meanwhile, it does not come back', async () => {
  const page = await open('the beans')
  await settle()
  await kind(page, 'todo')
  await act(async () => { await deleteOpenFilesBlock(NOTE, () => vault.fs.delete(NOTE)) })
  await kind(page, 'thought')
  await settle()
  expect(page.current.editorBody).toBe('')
  act(() => page.current.setEditorBody('something else'))
  await settle()
  expect(vault.files.get(NOTE)).not.toContain('beans')
})

it('written by something else meanwhile, it shows that', async () => {
  const page = await open('the beans')
  await settle()
  await kind(page, 'todo')
  await vault.fs.write(NOTE, vault.files.get(NOTE)!.replace('the beans', 'the beans, from the phone'))
  await kind(page, 'thought')
  await settle()
  expect(page.current.editorBody).toContain('from the phone')
})
