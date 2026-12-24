// @vitest-environment jsdom
// A draft is kept twice, on the device and in the vault. The one that is offered is the later one.
import { afterEach, expect, it, vi } from 'vitest'

import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { readAllDraftsBlock, writeDurableDraftBlock, writeHotDraftBlock } from '@/services/lego_blocks/integrations/noteDraftJournalStoreBlock'
import type { NoteDraftEntryBlock } from '@/services/lego_blocks/units/noteDraftJournalBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

afterEach(() => { localStorage.clear(); resetVaultFSInstance(); vi.restoreAllMocks() })

it('offers the strokes drawn last, also when there was no room for them on the device', async () => {
  setVaultFSInstance(createMemoryVaultFsBlock().fs)
  const draft = (content: string, at: string): NoteDraftEntryBlock => ({ id: 'd1', kind: 'excalidraw-delta', targetPath: 'a.excalidraw.md', content, updatedAt: at, createdTarget: false })
  const early = draft('{"order":["a"],"changed":[]}', '2026-12-25T10:00:00.000Z')
  writeHotDraftBlock(early)
  await writeDurableDraftBlock(early)
  // All 3,000 shapes were moved: some megabytes, more than the device's store takes.
  const late = draft('{"order":["a","b"],"changed":[]}', '2026-12-25T10:05:00.000Z')
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
  expect(writeHotDraftBlock(late)).toBe(false)
  await writeDurableDraftBlock(late)
  expect((await readAllDraftsBlock()).map(entry => entry.content)).toEqual([late.content])
})
