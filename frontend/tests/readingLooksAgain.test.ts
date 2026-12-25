// The Reading page looks at every highlight and every answer to a review again when the person comes back to it:
// it reads the files that changed, and says which it could not read.
import { afterEach, beforeEach, expect, it } from 'vitest'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { readReadingReviewEventsBlock } from '@/services/lego_blocks/integrations/readingReviewStoreBlock'
import { serializeReadingReviewLogBlock } from '@/services/lego_blocks/units/readingReviewBlock'
import { loadReadingLibraryOrch } from '@/services/orchestrators/readingLibraryOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const FOLDER = 'reading/highlights'
const marked = (id: string, ...quotes: string[]) => JSON.stringify({
  v: 1,
  source: { id, kind: 'markdown', title: id, path: `notes/${id}.md` },
  marks: Object.fromEntries(quotes.map((quote, at) => [`m${at}`, { kind: 'text', style: 'highlight', color: 'yellow', loc: {}, quote, note: '', at: 1000 + at, upd: 1000 + at, del: 0 }])),
})
let vault: ReturnType<typeof createMemoryVaultFsBlock>
let asked: string[]
beforeEach(() => {
  vault = createMemoryVaultFsBlock({
    [`${FOLDER}/shore/aaaaaa.json`]: marked('shore', 'The shore moves every winter'),
    [`${FOLDER}/tides/aaaaaa.json`]: marked('tides', 'The moon pulls twice a day'),
  })
  asked = []
  const { read, listFileStats } = vault.fs
  vault.fs.read = (path) => { if (path.startsWith('reading/')) asked.push(path); return read(path) }
  vault.fs.listFileStats = (path) => { if (path.startsWith('reading/')) asked.push(path); return listFileStats!(path) }
  setVaultFSInstance(vault.fs)
})
afterEach(() => { resetVaultFSInstance() })

it('another look reads only the files that changed', async () => {
  expect((await loadReadingLibraryOrch()).total).toBe(2)
  asked = []
  expect((await loadReadingLibraryOrch()).total).toBe(2)
  expect(asked.filter(path => path.endsWith('.json'))).toEqual([])
  await vault.fs.write(`${FOLDER}/tides/bbbbbb.json`, marked('tides', 'Neap tides are the small ones'))
  asked = []
  await loadReadingLibraryOrch()
  expect(asked.filter(path => path.endsWith('.json'))).toEqual([`${FOLDER}/tides/bbbbbb.json`])
})

it('a file iCloud has yet to bring, or a damaged one, is said to be unread and not that there is none', async () => {
  vault.files.delete(`${FOLDER}/tides/aaaaaa.json`)
  vault.files.set(`${FOLDER}/tides/.aaaaaa.json.icloud`, '')
  vault.files.set(`${FOLDER}/shore/aaaaaa.json`, '{ half')
  for (let look = 0; look < 2; look += 1) expect(await loadReadingLibraryOrch()).toMatchObject({ total: 0, unread: 2 })
})

it('the answers of days that are over are read once, and one that cannot be read is said', async () => {
  const answer = (key: string) => serializeReadingReviewLogBlock([{ key, at: 1000, grade: 'keep' }])
  const lines = [answer('shore/m0'), answer('tides/m0')]
  vault.files.set('reading/review/2026-01-04.aaaaaa.jsonl', lines[0])
  vault.files.set('reading/review/2026-01-05.aaaaaa.jsonl', lines[1])
  expect(await readReadingReviewEventsBlock(vault.fs)).toHaveLength(2)
  await vault.fs.write('reading/review/2026-01-05.aaaaaa.jsonl', lines[1] + lines[0])
  asked = []
  expect(await readReadingReviewEventsBlock(vault.fs)).toHaveLength(3)
  expect(asked.filter(path => path.endsWith('.jsonl'))).toEqual(['reading/review/2026-01-05.aaaaaa.jsonl'])
  await vault.fs.write('reading/review/2026-01-05.aaaaaa.jsonl', '')
  vault.fs.read = async () => { throw new Error('timed out') }
  await expect(readReadingReviewEventsBlock(vault.fs)).rejects.toThrow('timed out')
})
