// @vitest-environment jsdom
// The latest notes on the iPhone's Home pass over today's note, which its first screen shows; the Mac's widget names it.
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

const read = vi.hoisted(() => ({ paths: [] as string[] }))
vi.mock('@/services/orchestrators/latestNotesOrch', () => ({
  readLatestNotesOrch: async () => read.paths.map(path => ({ path, title: path, excerpt: '', changedAt: 0 })),
}))
import { useLatestNotesBlock } from '@/components/lego_blocks/hooks/shared/useLatestNotesBlock'
import { todaysNotePathBlock } from '@/services/lego_blocks/units/noteComposerBlock'

afterEach(cleanup)

const TODAY = todaysNotePathBlock()
it.each([
  ['the iPhone’s Home', true, [TODAY, 'a.md', 'b.md'], ['a.md', 'b.md']],
  ['the iPhone’s Home, with only today’s note', true, [TODAY], [TODAY]],
  ['the Mac', false, [TODAY, 'a.md'], [TODAY, 'a.md']],
])('%s', async (_where, withoutToday, paths, shown) => {
  read.paths = paths
  const { result } = renderHook(() => useLatestNotesBlock(12, false, withoutToday))
  await waitFor(() => expect(result.current?.map(note => note.path)).toEqual(shown))
})
