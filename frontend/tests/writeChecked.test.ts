import { beforeEach, expect, it } from 'vitest'

import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { getTabNoticesBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { tabField } from '@/services/lego_blocks/units/tabRecordCodecBlock'
import { addTabRecordOrch, defineTabCollectionOrch, loadTabRecordsOrch, removeTabRecordOrch, resetTabDataCachesOrch } from '@/services/orchestrators/tabDataOrch'
import { writeTabVaultTextOrch } from '@/services/orchestrators/tabVaultFilesOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

// A write that is in the file, and whose reading back fails. Found by tests/tabDataWalk.test.tsx, seed 42.
const beds = defineTabCollectionOrch({ tab: 'garden', name: 'beds', fields: { note: tabField.text() } })
let vault: ReturnType<typeof createMemoryVaultFsBlock>
/** After each write that many reads of the file fail. */
let failing = 0
let reads: { path: string; left: number } | null = null
let spoil: ((text: string) => string) | null = null
beforeEach(() => {
  resetTabDataCachesOrch()
  vault = createMemoryVaultFsBlock()
  failing = 0
  reads = null
  spoil = null
  const { read, write } = vault.fs
  vault.fs.write = async (path, text, options) => { await write(path, spoil ? spoil(text) : text, options); reads = { path, left: failing } }
  vault.fs.read = async (path) => {
    if (reads?.path === path && reads.left > 0) { reads.left -= 1; throw new Error('the disk is busy') }
    return read(path)
  }
  setVaultFSInstance(vault.fs)
})
const unchecked = () => getTabNoticesBlock().filter(({ text }) => text.includes('could not be read back')).length

it('is looked at again, and is saved', async () => {
  failing = 1
  const before = unchecked()
  await addTabRecordOrch(beds, { title: 'One' })
  await writeTabVaultTextOrch('garden', 'a.md', 'words', { was: null })
  expect(vault.files.get('a.md')).toBe('words')
  expect(unchecked()).toBe(before)
})

it('is not called "not saved" when it cannot be checked: added again, there were two', async () => {
  failing = 3
  const before = unchecked()
  await addTabRecordOrch(beds, { title: 'One' })
  expect(unchecked()).toBe(before + 1)
  reads = null
  expect((await loadTabRecordsOrch(beds)).records).toHaveLength(1)
})

it('an item is not taken out when its copy could not be checked, and is there when it is put back', async () => {
  const { id, path } = await addTabRecordOrch(beds, { title: 'One' })
  failing = 3
  await expect(removeTabRecordOrch(beds, id)).rejects.toThrow('left where it is')
  expect(vault.files.has(path)).toBe(true)
  failing = 0
  const { restore } = await removeTabRecordOrch(beds, id)
  expect(vault.files.has(path)).toBe(false)
  failing = 3
  expect((await restore()).title).toBe('One')
  expect(vault.files.has(path)).toBe(true)
})

it('another text read back stays an error', async () => {
  spoil = text => text.slice(0, 5)
  await expect(addTabRecordOrch(beds, { title: 'One' })).rejects.toThrow('did not save correctly')
})
