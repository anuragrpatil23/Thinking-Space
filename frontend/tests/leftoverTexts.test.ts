// @vitest-environment jsdom
// A note whose write was ended before its name was taken: offered, never put back by itself.
import { expect, it, vi } from 'vitest'

import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'
import { keepLeftoverTextsBlock } from '@/services/lego_blocks/integrations/leftoverTextsBlock'
import { readAllDraftsBlock, writeDurableDraftBlock } from '@/services/lego_blocks/integrations/noteDraftJournalStoreBlock'

const vault = createMemoryVaultFsBlock()
vi.mock('@/services/lego_blocks/integrations/fsBlock', async original => ({ ...await original<object>(), getVaultFS: () => vault.fs }))

it('is a draft with its name and its time, once, and a drawing stays where it is', async () => {
  const at = Date.parse('2026-12-20T08:30:00.000Z')
  const left = ['notes/a.md', 'notes/b.md', 'notes/c.excalidraw.md'].map((target, n) => ({ target, at, temp: target.replace('/', '/.') + `.thinkspc-tmp-1-${n}-x` }))
  for (const { temp, target } of left) await vault.fs.write(temp, `text of ${target}`)
  vault.fs.leftovers = async () => left
  // b's words are in a draft already
  await writeDurableDraftBlock({ id: 'b', targetPath: 'notes/b.md', content: 'text of notes/b.md and more', updatedAt: '2026-12-20T08:30:01.000Z', createdTarget: false })

  expect(await keepLeftoverTextsBlock()).toBe(1)
  const drafts = await readAllDraftsBlock()
  expect(drafts.find(({ targetPath }) => targetPath === 'notes/a.md')).toMatchObject({ content: 'text of notes/a.md', updatedAt: '2026-12-20T08:30:00.000Z' })
  expect(drafts).toHaveLength(2)
  expect([...vault.files.keys()].filter(file => file.startsWith('notes/'))).toEqual([left[2].temp])
})
