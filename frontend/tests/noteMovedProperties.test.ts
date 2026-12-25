import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'

import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { moveNoteOrch } from '@/services/orchestrators/moveNoteOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

let vault: ReturnType<typeof createMemoryVaultFsBlock>
beforeEach(() => { vault = createMemoryVaultFsBlock(); setVaultFSInstance(vault.fs) })

// A note made on New Note and put into another folder is written there anew, and its first file goes.
it('a note moved to another folder keeps the properties a person gave it', async () => {
  const NOTE = '---\nuuid: old\nkey: lamps\ntitle: Lamps\ntype: thought\nemotions:\n  - calm\ntags:\n  - thought\nroom: hall # the big one\nday: 2026-08-01\nseen:\n  - 1.10\n---\n\nWarm.\n'
  vault.files.set('a/lamps.md', NOTE)
  const { path } = await moveNoteOrch({
    content: NOTE, folder: 'b', filename: 'lamps.md', kind: 'thought', emotions: [], tags: [],
    origin: { path: 'a/lamps.md', lastWritten: NOTE, sessionStart: '', createdHere: true },
  })
  const moved = String(vault.files.get(path))
  expect(path).toBe('b/lamps.md')
  expect(vault.files.has('a/lamps.md')).toBe(false)
  expect(moved).toContain('\nroom: hall # the big one\nday: 2026-08-01\nseen:\n  - 1.10\n---\n\nWarm.')
  expect(moved).not.toMatch(/uuid: old|emotions/)
  expect(moved.match(/^title:/gm)).toHaveLength(1)
})
