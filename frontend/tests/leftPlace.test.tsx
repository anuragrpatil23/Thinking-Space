// @vitest-environment jsdom
// The note that was open when iOS ended the app is there again, for a sitting; a crash starts on Home.
import 'fake-indexeddb/auto'
import '@/components/orchestrators/useNoteComposerOrch'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LEFT_PLACE_LASTS_MS_BLOCK, comeBackBlock, leavePlaceBlock, noteToOpenBlock, sayOpenNoteBlock, stayedBlock } from '@/services/lego_blocks/units/leftPlaceBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

let vault = createMemoryVaultFsBlock()
vi.mock('@/services/lego_blocks/integrations/fsBlock', async (original) => ({
  ...await original<typeof import('@/services/lego_blocks/integrations/fsBlock')>(),
  getVaultFS: () => vault.fs,
}))
const { useNoteComposerOrch } = await import('@/components/orchestrators/useNoteComposerOrch')

beforeEach(() => { localStorage.clear(); sayOpenNoteBlock(null) })
afterEach(cleanup)

it('goes back to a note within a sitting, once, and not after it', () => {
  leavePlaceBlock('/thinking-space?file=a.md', 1000)
  expect(comeBackBlock(1000 + LEFT_PLACE_LASTS_MS_BLOCK - 1)).toBe('/thinking-space?file=a.md')
  expect(comeBackBlock(2000)).toBeNull()
  leavePlaceBlock('/new-thought', 1000)
  expect(comeBackBlock(1000 + LEFT_PLACE_LASTS_MS_BLOCK)).toBeNull()
})

it('any other page starts on Home, and so does an app that was in front when it ended', () => {
  leavePlaceBlock('/settings', 1000)
  expect(comeBackBlock(1001)).toBeNull()
  leavePlaceBlock('/new-thought', 1000)
  stayedBlock()
  expect(comeBackBlock(1001)).toBeNull()
})

it.each([
  ['a thought', 'thoughts/2026-12-24-2.md'],
  ['a folder picked by hand', 'work/deep/Plan.md'],
])('New Note opens on the note that was left: %s', async (_name, path) => {
  vault = createMemoryVaultFsBlock({ [path]: 'Half a thought\n' })
  sayOpenNoteBlock(path)
  leavePlaceBlock('/new-thought')
  comeBackBlock()
  const { result } = renderHook(() => useNoteComposerOrch())
  await waitFor(() => expect(result.current.editorBody).toContain('Half a thought'))
  expect(result.current.targetPath).toBe(path)
  expect(noteToOpenBlock()).toBeNull()
})
