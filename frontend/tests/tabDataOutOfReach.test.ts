// A tab's folder that is there and cannot be reached (iCloud, a disk still waking) is not an empty tab.
import { beforeEach, expect, it } from 'vitest'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'
import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { addTabRecordOrch, defineTabCollectionOrch, defineTabJournalOrch, loadTabJournalOrch, loadTabRecordsOrch, updateTabRecordOrch } from '@/services/orchestrators/tabDataOrch'
import { listTabFilesOrch } from '@/services/orchestrators/tabFilesOrch'

const books = defineTabCollectionOrch({ tab: 'reading', name: 'books', fields: {} })
let vault: ReturnType<typeof createMemoryVaultFsBlock>
/** Every path with this in it is there, and nobody can say so. */
let away: string | null
beforeEach(() => {
  away = null
  vault = createMemoryVaultFsBlock()
  const { read, list, stat, exists, listFileStats } = vault.fs
  const reach = (path: string) => { if (away !== null && path.includes(away)) throw new Error('Operation timed out') }
  vault.fs.read = async (path) => { reach(path); return read(path) }
  vault.fs.list = async (path) => { reach(path); return list(path) }
  vault.fs.stat = async (path) => { reach(path); return stat(path) }
  vault.fs.listFileStats = async (path) => { reach(path); return listFileStats!(path) }
  vault.fs.exists = async path => (away === null || !path.includes(away)) && exists(path)
  setVaultFSInstance(vault.fs)
})

it('the items are not "none" while their folder cannot be reached', async () => {
  expect(await loadTabRecordsOrch(books)).toEqual({ records: [], unreadable: [] })
  await addTabRecordOrch(books, { title: 'Mine' })
  away = 'books'
  await expect(loadTabRecordsOrch(books)).rejects.toThrow('timed out')
  away = null
  expect((await loadTabRecordsOrch(books)).records).toHaveLength(1)
})

it('an item that could not be read once is there again at the next look', async () => {
  const { id, path } = await addTabRecordOrch(books, { title: 'Mine' })
  away = `${id}.md`
  expect((await loadTabRecordsOrch(books)).unreadable).toEqual([{ path, reason: 'Operation timed out' }])
  await expect(updateTabRecordOrch(books, id, { title: 'Yours' })).rejects.toThrow('cannot be read, so nothing was changed')
  away = null
  expect(await loadTabRecordsOrch(books)).toMatchObject({ records: [{ title: 'Mine' }], unreadable: [] })
})

it('a journal says that it cannot be read, and a list of files does not come back empty', async () => {
  const journal = defineTabJournalOrch({ tab: 'reading', name: 'log' })
  vault.files.set(journal.path, '### 2026-01-05\nHello\n')
  vault.files.set('personal-tabs/reading/inbox/a.pdf', 'x')
  away = 'reading'
  expect((await loadTabJournalOrch(journal)).unreadable).toHaveLength(1)
  await expect(listTabFilesOrch('reading', 'personal-tabs/reading/inbox')).rejects.toThrow('timed out')
  away = null
  expect(await listTabFilesOrch('reading', 'personal-tabs/reading/inbox')).toHaveLength(1)
})
