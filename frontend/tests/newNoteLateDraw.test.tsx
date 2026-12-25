// @vitest-environment jsdom
// New Note when the page is drawn late, as on a Mac with its hands full: act() draws it only at its end.
// See docs/contracts/DURABILITY.md.

import 'fake-indexeddb/auto'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it } from 'vitest'

import { useNoteComposerOrch } from '@/components/orchestrators/useNoteComposerOrch'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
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
