// An index made before notes without a uuid got rows is put right by one slow reading.
import { createDiskVaultBlock, noteText, resetVaultCacheBlock } from './helpers/syncVaultBlock'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bulkDeleteLinksForFiles, bulkDeleteNodesByPaths, bulkUpsertNodes, deleteDb, getAllLinks, getAllNodes, getVaultFileRecordsByPaths } from '@/services/lego_blocks/integrations/dbBlock'
import { readNotesOnceOrch, startReadingNotesOnceOrch } from '@/services/orchestrators/readNotesOnceOrch'
import { fullSync, getNotesReadUpTo, setNotesReadUpTo, smartSync, syncSingleFile } from '@/services/orchestrators/vaultSyncOrch'

vi.mock('@/services/lego_blocks/units/debugLogBlock', async original => ({ ...await original<object>(), logError: () => undefined }))
const app = vi.hoisted(() => ({ isElectron: true }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', async original => ({ ...await original<object>(), isElectron: () => app.isElectron }))

beforeEach(() => { resetVaultCacheBlock(); app.isElectron = true })
afterEach(async () => { vi.useRealTimers(); await deleteDb() })

const COUNT = 30
const path = (n: number) => `notes/${String(n).padStart(2, '0')}.md`
const bare = (n: number, words = 'words') => `---\ntitle: Note ${n}\n---\n\n${words} [[home]]`

/** A vault as an older version left it: every file processed, but notes without a row or links. */
async function oldIndex() {
  const files: Record<string, string> = { 'home.md': noteText({ uuid: 'home', body: '[[03]]' }), 'ai-activity/s.md': bare(99), 'plain.md': 'No properties [[03]]' }
  for (let n = 0; n < COUNT; n++) files[path(n)] = bare(n)
  const vault = createDiskVaultBlock(files)
  await smartSync(vault.fs)
  const all = Object.keys(files)
  await bulkDeleteNodesByPaths(all.filter(file => file !== 'home.md'))
  await bulkDeleteLinksForFiles(all)
  await bulkUpsertNodes([{ filePath: 'ai-activity/s.md', title: 'by chance', type: 'thought', level: 5 } as never])
  setNotesReadUpTo('')
  vault.resetCalls()
  return vault
}
const rows = async () => (await getAllNodes()).map(node => node.filePath).sort()
const ALL_ROWS = ['home.md', ...Array.from({ length: COUNT }, (_, n) => path(n))]
const read = (fs: Awaited<ReturnType<typeof oldIndex>>['fs'], isStopped = () => false) => readNotesOnceOrch({ fs, isStopped, restMs: 0 })

describe('reading all notes once', () => {
  it('gives every note its row and links, reads each file one time, and writes none', async () => {
    const vault = await oldIndex()
    await read(vault.fs)
    expect(await rows()).toEqual(ALL_ROWS)
    expect(await getAllLinks()).toHaveLength(COUNT + 1)
    expect([...vault.calls.read].sort()).toEqual([...ALL_ROWS, 'plain.md'].sort())
    expect(vault.calls.write).toEqual([])
    expect(getNotesReadUpTo()).toBeNull()
    vault.resetCalls()
    await read(vault.fs)
    await smartSync(vault.fs)
    expect(vault.calls.read).toEqual([])
  })

  it('stops when asked and goes on where it stopped', async () => {
    const vault = await oldIndex()
    let asked = 0
    await read(vault.fs, () => asked++ === 2)
    const first = vault.calls.read.length
    expect(first).toBe(16)
    await read(vault.fs)
    expect(new Set(vault.calls.read).size).toBe(vault.calls.read.length)
    expect(await rows()).toEqual(ALL_ROWS)
  })

  it('leaves a note that was saved meanwhile as the save left it', async () => {
    const vault = await oldIndex()
    let asked = 0
    const save = () => { if (asked++ === 0) vault.put(path(20), bare(20, 'newer')); return false }
    vault.put(path(25), bare(25, 'saved'))
    const saved = syncSingleFile(path(25), vault.fs)
    await read(vault.fs, save)
    await saved
    await smartSync(vault.fs)
    const excerpts = new Map((await getAllNodes()).map(node => [node.filePath, node.bodyExcerpt]))
    expect(excerpts.get(path(20))).toBe('newer [[home]]')
    expect(excerpts.get(path(25))).toBe('saved [[home]]')
  })

  it('leaves a file it cannot read to the next sync', async () => {
    const vault = await oldIndex()
    vault.failReads.add(path(4))
    await read(vault.fs)
    expect((await getVaultFileRecordsByPaths([path(4)])).get(path(4))?.size).toBe(-1)
    vault.failReads.clear()
    await smartSync(vault.fs)
    expect(await rows()).toEqual(ALL_ROWS)
  })

  it('is not needed after a full sync, and never begins on the phone or in a browser', async () => {
    const vault = await oldIndex()
    app.isElectron = false
    vi.useFakeTimers()
    startReadingNotesOnceOrch()
    expect(vi.getTimerCount()).toBe(0)
    app.isElectron = true
    const stop = startReadingNotesOnceOrch()
    expect(vi.getTimerCount()).toBe(1)
    stop()
    expect(vi.getTimerCount()).toBe(0)
    vi.useRealTimers()
    await fullSync(vault.fs)
    expect(getNotesReadUpTo()).toBeNull()
  })
})
