import { expect, it } from 'vitest'

import { keepWrittenFrontmatterBlock } from '@/services/lego_blocks/units/frontmatterKeepWrittenBlock'
import { tabField } from '@/services/lego_blocks/units/tabRecordCodecBlock'
import { defineTabCollectionOrch, resetTabDataCachesOrch, updateTabRecordOrch } from '@/services/orchestrators/tabDataOrch'
import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

it('a save keeps the comments and the lines it does not change', async () => {
  const beds = defineTabCollectionOrch({ tab: 'garden', name: 'beds', fields: { note: tabField.text(), tags: tabField.list() } })
  const path = `${beds.folder}/one.md`
  const vault = createMemoryVaultFsBlock({ [path]: `---
# where it stands
title: 'One'
tags: [shade, "north side"] # as the sign says
note: old
size:
  # in metres
  wide: 2

# mine
odd:   {a: 1}
# the end
---

# Words
` })
  resetTabDataCachesOrch()
  setVaultFSInstance(vault.fs)
  await updateTabRecordOrch(beds, 'one', { note: 'new' })
  const text = vault.files.get(path)!
  for (const kept of ["# where it stands\ntitle: 'One'\n", 'tags: [shade, "north side"] # as the sign says\n', 'note: new\n', 'size:\n  # in metres\n  wide: 2\n', '# mine\nodd:   {a: 1}\n', '# the end\n', '\n# Words\n']) expect(text).toContain(kept)
  await updateTabRecordOrch(beds, 'one', { note: 'newer' })
  expect(vault.files.get(path)!.replace(/updated: .*/, '')).toBe(text.replace('note: new', 'note: newer').replace(/updated: .*/, ''))
})

const note = (yaml: string) => `---\n${yaml}\n---\n\nBody\n`
it.each([
  ['a field taken out', '# why\na: 1\nb: 2', 'b: 2', '# why'],
  ['a text over several lines, with what looks like a comment', 'a: |\n  one\n  # not a comment\nb: 2', 'a: |\n  one\n  # not a comment\nb: 3', 'b: 3'],
  ['one that leans on another', 'a: &x [1]\nb: *x', 'a:\n  - 1\nb:\n  - 1', 'b:'],
  ['a list that is not set in', 'a:\n- 1\n- 2 # two\nb: 1', 'a:\n  - 1\n  - 2\nb: 2', '- 2 # two'],
])('says the same as what was to be written: %s', (_what, before, next, holds) => {
  const kept = keepWrittenFrontmatterBlock(note(before), note(next))
  expect(kept).toContain(holds)
  expect(kept).toMatch(/\n---\n\nBody\n$/)
})
