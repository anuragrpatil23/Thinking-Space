import { createDiskVaultBlock, noteText, resetVaultCacheBlock } from './helpers/syncVaultBlock'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { BrowserVaultFS } from '@/services/lego_blocks/integrations/browserVaultFsBlock'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { deleteDb, getAllLinks, getNodeByPath, getVaultAssetIndexRecords, getVaultFileIndexRecords } from '@/services/lego_blocks/integrations/dbBlock'
import {
  addSyncExcludedPathPrefix, getSyncSkippedPathPrefixesBlock, getStoredSyncExcludedPathPrefixes, isFolderSyncSkippedBlock, isPathSyncExcluded,
} from '@/services/lego_blocks/units/vaultSyncExclusionsBlock'
import { registerTabDataFoldersBlock, resetTabDataFoldersBlock } from '@/services/lego_blocks/units/tabDataFoldersBlock'
import { rewriteMovedPathReferencesOrch } from '@/services/orchestrators/movedPathReferencesOrch'
import { syncChangedPaths } from '@/services/orchestrators/vaultChangedPathsSyncOrch'
import { setLastSyncTimestamp, smartSync } from '@/services/orchestrators/vaultSyncOrch'

// A folder a tab's syncs write data in is kept out of the index; the notes a person writes in it are not.

const NOTES = ['companies/*/*-study.md', 'companies/*/calls/*.md', 'gaps/**/*.md', 'sim/*.md']

beforeEach(resetVaultCacheBlock)
afterEach(async () => { resetTabDataFoldersBlock(); resetVaultFSInstance(); await deleteDb() })

describe('which files are notes', () => {
  beforeEach(() => { addSyncExcludedPathPrefix('trade', NOTES); addSyncExcludedPathPrefix('ticks') })

  it.each([
    ['trade/gaps/first.md', false], ['trade/gaps/zlum/2026/first.md', false], ['trade/companies/ZLUM/zlum-study.md', false],
    ['trade/companies/ZLUM/ZLUM-Study.MD', false], ['trade/companies/ZLUM/calls/2026-08.md', false], ['trade/sim/plan.md', false],
    ['trade/companies/ZLUM/prices.csv', true], ['trade/companies/ZLUM/positions/stock.md', true], ['trade/companies/ZLUM/ZLUM-index.md', true],
    ['trade/companies/ZLUM/calls/raw.json', true], ['trade/feed/2026-12-01.md', true], ['trade/sim/papers/copy.md', true], ['trade/new-kind/x.md', true],
    ['trade', true], ['ticks/gaps/first.md', true], ['trader/x.md', false], ['notes/x.md', false],
  ])('%s is left out: %s', (path, isOut) => { expect(isPathSyncExcluded(path)).toBe(isOut) })

  it.each([
    ['trade', false], ['trade/companies', false], ['trade/companies/ZLUM', false], ['trade/companies/ZLUM/calls', false], ['trade/gaps/a/b', false],
    ['trade/companies/ZLUM/options', true], ['trade/feed', true], ['ticks', true], ['ticks/a', true], ['notes', false],
  ])('a walk passes the folder %s by: %s', (path, isSkipped) => { expect(isFolderSyncSkippedBlock(path, getStoredSyncExcludedPathPrefixes())).toBe(isSkipped) })

  it('gives a walk that knows only whole folders those without notes, and git both', () => {
    expect(getSyncSkippedPathPrefixesBlock()).toEqual(['ticks'])
    expect(getStoredSyncExcludedPathPrefixes()).toEqual(['trade', 'ticks'])
  })

  it('takes the same words from a tab\'s own list of folders', () => {
    registerTabDataFoldersBlock('money', [{ path: 'Money', indexed: false, notes: ['letters/*.md'] }])
    expect(isPathSyncExcluded('Money/letters/bank.md')).toBe(false)
    expect(isPathSyncExcluded('Money/2026-12.csv')).toBe(true)
  })
})

describe('the index', () => {
  const start = () => createDiskVaultBlock({
    'plan.md': noteText({ uuid: 'plan', title: 'Plan', body: 'See [[first]]' }),
    'trade/gaps/zlum/first.md': noteText({ uuid: 'gap', title: 'First gap', body: 'From [the plan](../../../plan.md) and [[plan]].' }),
    'trade/companies/ZLUM/positions/stock.md': noteText({ uuid: 'stock', title: 'Stock' }),
    'trade/companies/ZLUM/prices.csv': 'date,price\n',
  })
  const listed = async () => (await getVaultFileIndexRecords()).map(record => record.path).sort()

  it('takes the notes in, with their links, and nothing the syncs write', async () => {
    const vault = start()
    // As an app before this did: the whole folder left out.
    addSyncExcludedPathPrefix('trade')
    await smartSync(vault.fs)
    expect(await listed()).toEqual(['plan.md'])
    addSyncExcludedPathPrefix('trade', NOTES)
    vault.resetCalls()
    await smartSync(vault.fs)
    expect(await listed()).toEqual(['plan.md', 'trade/gaps/zlum/first.md'])
    expect(vault.calls.read).toContain('trade/gaps/zlum/first.md')
    expect(vault.calls.read).not.toContain('trade/companies/ZLUM/positions/stock.md')
    expect((await getNodeByPath('trade/gaps/zlum/first.md'))?.title).toBe('First gap')
    expect((await getAllLinks()).some(link => link.sourceFilePath === 'trade/gaps/zlum/first.md' && link.targetFilePath === 'plan.md')).toBe(true)
    expect(await getVaultAssetIndexRecords()).toEqual([])
    // Nothing was written to the vault, and another sync reads none of it again.
    expect(vault.calls.write).toEqual([])
    vault.resetCalls()
    await smartSync(vault.fs)
    expect(vault.calls.read).toEqual([])
  })

  it('does nothing when a sync writes its data, and follows a note that changed', async () => {
    const vault = start()
    addSyncExcludedPathPrefix('trade', NOTES)
    await smartSync(vault.fs)
    setLastSyncTimestamp(vault.now())
    vault.resetCalls()
    vault.put('trade/companies/ZLUM/positions/stock.md', noteText({ uuid: 'stock', title: 'Stock, new price', updated: 3 }))
    vault.put('trade/companies/ZLUM/prices.csv', 'date,price\n2026-12-01,3\n')
    await syncChangedPaths([{ path: 'trade/companies/ZLUM/positions/stock.md', type: 'change' }, { path: 'trade/companies/ZLUM/prices.csv', type: 'change' }] as never, vault.fs)
    expect(vault.calls.read).toEqual([])
    vault.put('trade/gaps/zlum/first.md', noteText({ uuid: 'gap', title: 'Filled', updated: 4 }))
    await syncChangedPaths([{ path: 'trade/gaps/zlum/first.md', type: 'change' }] as never, vault.fs)
    expect((await getNodeByPath('trade/gaps/zlum/first.md'))?.title).toBe('Filled')
  })

  it('corrects a link inside such a note when the note it names gets another name', async () => {
    const vault = start()
    setVaultFSInstance(vault.fs)
    addSyncExcludedPathPrefix('trade', NOTES)
    await smartSync(vault.fs)
    vault.move('plan.md', 'bigger-plan.md')
    expect(await rewriteMovedPathReferencesOrch('plan.md', 'bigger-plan.md')).toEqual({ updatedFiles: 1 })
    expect(vault.files.get('trade/gaps/zlum/first.md')).toContain('[[bigger-plan]]')
    expect(vault.files.get('trade/gaps/zlum/first.md')).toContain('(../../../bigger-plan.md)')
    expect(vault.files.get('trade/gaps/zlum/first.md')).not.toMatch(/\[\[plan\]\]/)
  })
})

it('the browser walks into the folder for its notes, and past the rest', async () => {
  addSyncExcludedPathPrefix('trade', NOTES)
  const listedFolders: string[] = []
  const folder = (path: string, entries: Record<string, unknown>) => ({ kind: 'directory', async *entries() { listedFolders.push(path); yield* Object.entries(entries) } })
  const file = { kind: 'file', getFile: async () => ({ size: 1, lastModified: 1000 }) }
  const root = folder('', { 'a.md': file, trade: folder('trade', { feed: folder('trade/feed', { 'x.md': file }), gaps: folder('trade/gaps', { 'g.md': file }) }) })
  const walked = await new BrowserVaultFS(root as unknown as FileSystemDirectoryHandle).walkVault(['.md'])
  expect(walked.map(entry => entry.path).sort()).toEqual(['a.md', 'trade/gaps/g.md'])
  expect(listedFolders).not.toContain('trade/feed')
})
