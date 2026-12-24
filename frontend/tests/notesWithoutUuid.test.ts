// Most notes a person or an agent writes elsewhere have no uuid, and many no properties
// at all. Links to them, from them and their place in the lists must not depend on that.
import { createDiskVaultBlock, noteText, resetVaultCacheBlock } from './helpers/syncVaultBlock'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyFileIndexChanges, bulkUpsertNodes, deleteDb, getAllLinks, getAllNodes, getChildren, getNodeByPath, getVaultFileIndexPaths, searchNodes } from '@/services/lego_blocks/integrations/dbBlock'
import { setCachedFilePaths } from '@/services/lego_blocks/integrations/vaultNoteIndexerBlock'
import { rewriteMovedPathReferencesOrch } from '@/services/orchestrators/movedPathReferencesOrch'
import { syncChangedPaths } from '@/services/orchestrators/vaultChangedPathsSyncOrch'
import { fullSync, smartSync, syncSingleFile } from '@/services/orchestrators/vaultSyncOrch'

// The debug panel needs a window; a key conflict is reported there.
vi.mock('@/services/lego_blocks/units/debugLogBlock', async original => ({ ...await original<object>(), logError: () => undefined }))
const open = vi.hoisted(() => ({ fs: null as unknown }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', async original => ({ ...await original<object>(), getVaultFS: () => open.fs }))

beforeEach(resetVaultCacheBlock)
afterEach(async () => { vi.restoreAllMocks(); await deleteDb() })

const bare = (n: number, body = '') => `---\ntitle: Headline ${n}\ntags: [tag${n}]\nparent: home\ntype: thought\nupdated_at: "2026-01-01"\n---\n\nwords${n} ${body}`
const FILES = {
  'home.md': noteText({ uuid: 'home', body: '[[one]] [[two]] [[plain]] [text](notes/one.md)' }),
  'notes/one.md': bare(1, '[[home]] [[two]]'),
  'notes/two.md': bare(2, '[[one]]'),
  'notes/three.md': bare(3),
  'notes/plain.md': 'No properties, but a link to [[one]]',
}

async function synced(files: Record<string, string> = FILES) {
  const vault = createDiskVaultBlock(files)
  open.fs = vault.fs
  await smartSync(vault.fs)
  return vault
}
const linksFrom = async (source: string) =>
  (await getAllLinks()).filter(link => link.sourceFilePath === source).map(link => link.targetFilePath).sort()
const lastLine = (vault: Awaited<ReturnType<typeof synced>>, path: string) => vault.files.get(path)!.trim().split('\n').pop()

describe('links to notes without a uuid or without properties', () => {
  it.each([
    ['notes/one.md', 'notes/first.md', '[[first]] [[two]] [[plain]] [text](notes/first.md)'],
    ['notes/plain.md', 'other/bare.md', '[[one]] [[two]] [[bare]] [text](notes/one.md)'],
  ])('are rewritten when %s is renamed in the app', async (from, to, expected) => {
    const vault = await synced()
    vault.move(from, to)
    await rewriteMovedPathReferencesOrch(from, to)
    expect(lastLine(vault, 'home.md')).toBe(expected)
  })

  it('are rewritten when a folder of them moves, those between them kept', async () => {
    const vault = await synced()
    for (const name of ['one', 'two', 'three', 'plain']) vault.move(`notes/${name}.md`, `moved/${name}.md`)
    await rewriteMovedPathReferencesOrch('notes', 'moved')
    expect(lastLine(vault, 'home.md')).toBe('[[one]] [[two]] [[plain]] [text](moved/one.md)')
    expect(await linksFrom('home.md')).toEqual(['moved/one.md', 'moved/one.md', 'moved/plain.md', 'moved/two.md'])
  })

  it('stay in the index when the linking note is saved long after the last sync', async () => {
    const vault = await synced()
    const before = await linksFrom('home.md')
    expect(before).toEqual(['notes/one.md', 'notes/one.md', 'notes/plain.md', 'notes/two.md'])
    const later = Date.now() + 60_000 // the list a sync leaves in memory is let go after 30 s
    vi.spyOn(Date, 'now').mockReturnValue(later)
    await syncSingleFile('home.md', vault.fs)
    expect(await linksFrom('home.md')).toEqual(before)
  })

  it('are found by the paths of the rows in a cache with no list of files, the command line tool\'s saved one', async () => {
    await synced()
    await applyFileIndexChanges({ files: { put: [], remove: Object.keys(FILES) }, assets: { put: [], remove: [] } })
    setCachedFilePaths(new Set())
    expect(await getVaultFileIndexPaths()).toContain('home.md')
  })

  it.each(['a whole sync', 'the watcher'])('from one that was deleted go with it (%s)', async way => {
    const vault = await synced({ ...FILES, 'notes/four.md': bare(4, '[[one]]') })
    expect(await linksFrom('notes/one.md')).not.toEqual([])
    vault.remove('notes/one.md')
    if (way === 'the watcher') await syncChangedPaths([{ kind: 'unlink', path: 'notes/one.md' }], vault.fs)
    else await smartSync(vault.fs)
    expect(await linksFrom('notes/one.md')).toEqual([])
  })

  it('inside a note without properties are rewritten too, after a sync and after a save', async () => {
    const vault = await synced()
    expect(await linksFrom('notes/plain.md')).toEqual(['notes/one.md'])
    vault.put('notes/plain.md', 'No properties, [[one]] and [[home]]')
    await syncSingleFile('notes/plain.md', vault.fs)
    expect(await linksFrom('notes/plain.md')).toEqual(['home.md', 'notes/one.md'])
    vault.move('home.md', 'house.md')
    await rewriteMovedPathReferencesOrch('home.md', 'house.md')
    expect(lastLine(vault, 'notes/plain.md')).toBe('No properties, [[one]] and [[house]]')
  })

  it('are not doubled by a sync of one folder', async () => {
    const vault = await synced()
    await fullSync(vault.fs, { rootPath: 'notes' })
    expect(await linksFrom('notes/two.md')).toEqual(['notes/one.md'])
  })
})

describe('a note without a uuid', () => {
  const rows = async () => (await getAllNodes()).map(node => node.filePath).sort()
  const ALL = ['home.md', 'notes/one.md', 'notes/three.md', 'notes/two.md']

  it('has one row after a whole sync, a second one, and changes made outside', async () => {
    const vault = await synced()
    expect(await rows()).toEqual(ALL)
    expect((await getChildren('home')).map(node => node.filePath).sort()).toEqual(ALL.slice(1))
    await smartSync(vault.fs)
    for (const body of ['changed', 'changed again']) {
      vault.put('notes/one.md', bare(1, body))
      vault.put('notes/two.md', bare(2, body))
      await smartSync(vault.fs)
      // Its `updated_at` stayed as it was: nobody but the app keeps that up to date.
      expect((await getNodeByPath('notes/one.md'))?.bodyExcerpt).toBe(`words1 ${body}`)
    }
    expect(await rows()).toEqual(ALL)
    expect(vault.calls.write).toEqual([])
  })

  it('has one row when it is saved in the app, and keeps it at each save', async () => {
    const vault = createDiskVaultBlock({ ...FILES, 'notes/keyed.md': bare(9).replace('type:', 'key: nine\ntype:') })
    open.fs = vault.fs
    for (const path of ['notes/one.md', 'notes/one.md', 'notes/keyed.md', 'notes/keyed.md']) expect(await syncSingleFile(path, vault.fs)).toBe(true)
    expect(await rows()).toEqual(['notes/keyed.md', 'notes/one.md'])
    expect(vault.calls.write).toEqual([])
  })

  it('has one row when the watcher names several at once', async () => {
    const vault = await synced()
    vault.put('notes/one.md', bare(1, 'x'))
    vault.put('notes/two.md', bare(2, 'x'))
    await syncChangedPaths([{ kind: 'change', path: 'notes/one.md' }, { kind: 'change', path: 'notes/two.md' }], vault.fs)
    expect(await rows()).toEqual(ALL)
  })

  it('keeps its one row when it gets a uuid, and when it loses it', async () => {
    const vault = await synced()
    for (const text of [noteText({ uuid: 'one' }), bare(1)]) {
      vault.put('notes/one.md', text)
      await smartSync(vault.fs)
      expect(await rows()).toEqual(ALL)
    }
  })

  it('that has several rows from before is left with one', async () => {
    const record = { filePath: 'notes/one.md', title: 'old', type: 'thought', level: 5 } as never
    await bulkUpsertNodes([record])
    const row = (await getAllNodes())[0]
    const db = await new Promise<IDBDatabase>((done, fail) => { const ask = indexedDB.open('ThinkingSpaceDB'); ask.onsuccess = () => done(ask.result); ask.onerror = () => fail(ask.error) })
    await new Promise(done => { const write = db.transaction('nodes', 'readwrite'); write.objectStore('nodes').add({ ...row, id: 99 }); write.oncomplete = done })
    db.close()
    expect(await rows()).toHaveLength(2)
    await bulkUpsertNodes([record])
    expect(await rows()).toHaveLength(1)
  })

  it('put where a note with a uuid was leaves that note its row', async () => {
    const vault = await synced()
    vault.move('home.md', 'z/home.md')
    vault.put('home.md', bare(6))
    await smartSync(vault.fs)
    expect(await rows()).toEqual([...ALL, 'z/home.md'])
  })

  it('with the key of another one is reported, and the rest of its batch is kept', async () => {
    const keyed = (n: number) => bare(n).replace('type:', 'key: same\ntype:')
    const vault = createDiskVaultBlock({ ...FILES, 'notes/x.md': keyed(7), 'notes/y.md': keyed(8) })
    open.fs = vault.fs
    const result = await smartSync(vault.fs)
    expect(result.errors).toMatchObject([{ path: 'notes/y.md', keyConflict: true }])
    expect(await rows()).toEqual(['home.md', 'notes/one.md', 'notes/three.md', 'notes/two.md', 'notes/x.md'])
  })

  it('that the app wrote for itself has no row, whichever way it came in', async () => {
    const vault = await synced({ ...FILES, 'ai-activity/sessions/s.md': bare(5, '[[one]]') })
    await syncSingleFile('ai-activity/sessions/s.md', vault.fs)
    expect(await rows()).toEqual(ALL)
    expect(await linksFrom('ai-activity/sessions/s.md')).toEqual(['notes/one.md'])
  })

  it('is found by its words among thousands of others', async () => {
    await bulkUpsertNodes(Array.from({ length: 1500 }, (_, n) => ({ filePath: `n/${n}.md`, title: n === 1499 ? 'the wanted one' : `note ${n}`, type: 'thought', level: 5 }) as never))
    expect((await searchNodes('wanted')).map(node => node.filePath)).toEqual(['n/1499.md'])
  })
})
