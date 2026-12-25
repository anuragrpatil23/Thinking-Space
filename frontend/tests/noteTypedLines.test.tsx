// @vitest-environment jsdom
// Lines of dashes typed at the top of a new note: around words, or around properties as in Obsidian.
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

const NOTE = 'thoughts/2026-12-17.md'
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
beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2026-12-17T12:00:00') })
})
afterEach(() => { cleanup(); vi.useRealTimers() })

async function typed(...texts: string[]) {
  const page = await open('---')
  for (const text of texts) act(() => page.current.setEditorBody(text))
  await settle()
  const saved = String(vault.files.get(NOTE))
  act(() => page.current.setEditorBody(`${page.current.editorBody} more`))
  await settle()
  return { saved, later: String(vault.files.get(NOTE)), shown: page.current.editorBody }
}

it('words between two lines are in the note once', async () => {
  const { saved, later, shown } = await typed('---\nMorning\n', '---\nMorning\n---', '---\nMorning\n---\nText')
  expect(saved.endsWith('---\n\n---\nMorning\n---\nText')).toBe(true)
  expect(later.match(/Morning/g)).toHaveLength(1)
  expect(shown).toBe('---\nMorning\n---\nText more')
})

it('properties typed there are the note\'s own', async () => {
  const { saved, later, shown } = await typed('---\nroom: hall\n---', '---\nroom: hall\n---\nText')
  expect(saved.startsWith('---\nroom: hall\nuuid: ')).toBe(true)
  expect(later.match(/room: hall/g)).toHaveLength(1)
  expect(later.endsWith('---\nText more')).toBe(true)
  expect(shown).toBe('Text more')
})
