import { afterEach, expect, it, vi } from 'vitest'
import { getCachedFilePathsArray, setCachedFilePaths } from '@/services/lego_blocks/integrations/vaultNoteIndexerBlock'

afterEach(() => { vi.useRealTimers() })

it('a list of the vault read again and found the same stays the same array, so what was built from it is not built anew', () => {
  vi.useFakeTimers()
  const first = setCachedFilePaths(new Set(['a.md', 'b/c.md']))
  vi.advanceTimersByTime(31_000)
  expect(getCachedFilePathsArray()).toBeNull()
  expect(setCachedFilePaths(new Set(['a.md', 'b/c.md']))).toBe(first)
  expect(getCachedFilePathsArray()).toBe(first)
  expect(setCachedFilePaths(new Set(['a.md', 'b/d.md']))).toEqual(['a.md', 'b/d.md'])
  expect(setCachedFilePaths(new Set(['a.md']))).toEqual(['a.md'])
})
