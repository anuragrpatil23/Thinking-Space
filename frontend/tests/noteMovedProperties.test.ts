import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'

import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { getNodeByUuid } from '@/services/lego_blocks/integrations/dbBlock'
import { parseNote } from '@/services/lego_blocks/units/yamlNoteBlock'
import { moveNoteOrch } from '@/services/orchestrators/moveNoteOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

let vault: ReturnType<typeof createMemoryVaultFsBlock>
beforeEach(() => { vault = createMemoryVaultFsBlock(); setVaultFSInstance(vault.fs) })

const NOTE = '---\nuuid: old\nkey: lamps\ntitle: The lamps\ntype: thought\nstatus: active\nlevel: 5\ncreated_at: 2026-08-01T10:00:00Z\nupdated_at: 2026-08-01T10:00:00Z\nemotions:\n  - calm\ntags:\n  - thought\n  - home\nroom: hall # the big one\nday: 2026-08-01\nseen:\n  - 1.10\n---\n\nWarm.\n'
const move = (origin: { sessionStart: string; createdHere: boolean }, kind: 'thought' | 'meeting' = 'thought') => {
  vault.files.set('a/lamps.md', NOTE)
  return moveNoteOrch({
    content: NOTE, folder: 'b', filename: 'lamps-2026.md', kind, emotions: ['calm'], tags: ['home', 'emotion/calm'],
    origin: { path: 'a/lamps.md', lastWritten: NOTE, ...origin },
  })
}

// In a browser a note put into another folder is written there anew, and its first file goes.
it('a note put into another folder is the same note', async () => {
  const { path } = await move({ sessionStart: '', createdHere: true })
  expect(vault.files.has('a/lamps.md')).toBe(false)
  expect(vault.files.get(path)).toBe(NOTE.replace('  - home\n', '  - home\n  - emotion/calm\n'))
  expect((await getNodeByUuid('old'))?.filePath).toBe(path)
})

it('and has the tag of its new kind', async () => {
  const { path } = await move({ sessionStart: '', createdHere: true }, 'meeting')
  expect(parseNote(String(vault.files.get(path)))?.frontmatter.tags).toEqual(['meeting', 'home', 'emotion/calm'])
})

it('one whose first file stays gets an id of its own, and what a person wrote there', async () => {
  const { path } = await move({ sessionStart: 'Words of before\n', createdHere: false })
  expect(vault.files.get('a/lamps.md')).toBe('Words of before\n')
  const moved = String(vault.files.get(path))
  expect(moved).toContain('\nroom: hall # the big one\nday: 2026-08-01\nseen:\n  - 1.10\n---\n\nWarm.')
  expect(moved).not.toContain('uuid: old')
  expect(moved.match(/^title:/gm)).toHaveLength(1)
})
