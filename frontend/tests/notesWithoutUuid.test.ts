// Most notes a person or an agent writes elsewhere have no uuid, and many no properties
// at all. Links to them, from them and their place in the lists must not depend on that.
import { createDiskVaultBlock, noteText, resetVaultCacheBlock } from './helpers/syncVaultBlock'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyFileIndexChanges, deleteDb, getAllLinks, getVaultFileIndexPaths } from '@/services/lego_blocks/integrations/dbBlock'
import { setCachedFilePaths } from '@/services/lego_blocks/integrations/vaultNoteIndexerBlock'
import { rewriteMovedPathReferencesOrch } from '@/services/orchestrators/fileSystemOrch'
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

  it('are not doubled by a sync of one folder', async () => {
    const vault = await synced()
    await fullSync(vault.fs, { rootPath: 'notes' })
    expect(await linksFrom('notes/two.md')).toEqual(['notes/one.md'])
  })
})
