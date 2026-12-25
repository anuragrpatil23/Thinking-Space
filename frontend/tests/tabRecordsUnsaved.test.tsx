// @vitest-environment jsdom
// A change to a tab's record whose save failed. docs/contracts/DURABILITY.md.

import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'

import { useTabRecordsBlock } from '@/components/lego_blocks/hooks/useTabRecordsBlock'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { getTabNoticesBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { tabField } from '@/services/lego_blocks/units/tabRecordCodecBlock'
import { addTabRecordOrch, defineTabCollectionOrch, resetTabDataCachesOrch } from '@/services/orchestrators/tabDataOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const books = defineTabCollectionOrch({ tab: 'shelf', name: 'books', fields: { author: tabField.text(), pages: tabField.number() } })
afterEach(() => { cleanup(); resetVaultFSInstance() })

async function open() {
  resetTabDataCachesOrch()
  const vault = createMemoryVaultFsBlock()
  setVaultFSInstance(vault.fs)
  const { id, path } = await addTabRecordOrch(books, { title: 'Example' })
  const view = renderHook(() => useTabRecordsBlock(books))
  await waitFor(() => expect(view.result.current.records).toHaveLength(1))
  const write = vault.fs.write
  return { ...view, id, file: () => vault.files.get(path)!, break: () => { vault.fs.write = async () => { throw new Error('disk full') } }, mend: () => { vault.fs.write = write }, failNext: () => { vault.fs.write = async () => { vault.fs.write = write; throw new Error('disk busy') } } }
}

it('stays on screen, also after a reload, and is saved by trying again', async () => {
  const tab = await open()
  tab.break()
  await act(async () => { await tab.result.current.update(tab.id, { body: 'a long thought' }) })
  expect(tab.result.current.records[0].body).toBe('a long thought')
  await act(async () => { await tab.result.current.reload() })
  expect(tab.result.current.records[0].body).toBe('a long thought')
  tab.mend()
  await act(async () => { await getTabNoticesBlock().slice(-1)[0].action!.run() })
  expect(tab.file()).toContain('a long thought')
})

it('goes along with the next change to the same record', async () => {
  const tab = await open()
  tab.break()
  await act(async () => { await tab.result.current.update(tab.id, { body: 'a long thought' }) })
  tab.mend()
  await act(async () => { await tab.result.current.update(tab.id, { author: 'someone' }) })
  expect(tab.file()).toContain('a long thought')
  expect(tab.file()).toContain('someone')
})

// Found by tests/tabDataWalk.test.tsx, seed 27.
it('does not bring an older change back over a newer one, when the older one failed late', async () => {
  const tab = await open()
  tab.failNext()
  await act(async () => {
    void tab.result.current.update(tab.id, { author: 'first' })
    await tab.result.current.update(tab.id, { author: 'second' })
  })
  expect(tab.result.current.records[0].author).toBe('second')
  await act(async () => { await tab.result.current.update(tab.id, { pages: 12 }) })
  expect(tab.file()).toContain('second')
})
