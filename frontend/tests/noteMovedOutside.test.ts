import { createDiskVaultBlock, noteText, resetVaultCacheBlock } from './helpers/syncVaultBlock'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteDb, getAllLinks, getAllNodes, getVaultAssetIndexRecords } from '@/services/lego_blocks/integrations/dbBlock'
import { rewriteMovedPathReferencesOrch } from '@/services/orchestrators/fileSystemOrch'
import { syncChangedPaths } from '@/services/orchestrators/vaultChangedPathsSyncOrch'
import { setLastSyncTimestamp, smartSync } from '@/services/orchestrators/vaultSyncOrch'

// The debug panel needs a window; a key conflict is reported there.
vi.mock('@/services/lego_blocks/units/debugLogBlock', async original => ({ ...await original<object>(), logError: () => undefined }))
const open = vi.hoisted(() => ({ fs: null as unknown }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', async original => ({ ...await original<object>(), getVaultFS: () => open.fs }))

type Vault = ReturnType<typeof createDiskVaultBlock>
type Move = (vault: Vault) => void

beforeEach(resetVaultCacheBlock)
afterEach(deleteDb)

const FILES = {
  'home.md': noteText({ uuid: 'home', body: '[[b]] and [text](notes/b.md)' }),
  'notes/b.md': noteText({ uuid: 'b', body: '[[home]]' }),
  'notes/z.md': noteText({ uuid: 'z' }),
  'notes/plain.md': 'No frontmatter',
  'notes/paper.pdf': 'pdf',
}

/** A vault the app has seen, then changed while the app was not looking. */
async function known(files: Record<string, string> = FILES): Promise<Vault> {
  const vault = createDiskVaultBlock(files)
  open.fs = vault.fs
  await smartSync(vault.fs)
  await vi.waitFor(async () => expect((await getVaultAssetIndexRecords()).length).toBeGreaterThan(0))
  setLastSyncTimestamp(vault.now() - 1)
  vault.resetCalls()
  return vault
}
const sync = async (vault: Vault, change: Move) => { change(vault); await smartSync(vault.fs) }
const linksTo = async (source: string, text: string) =>
  (await getAllLinks()).filter(link => link.sourceFilePath === source && link.rawText === text).map(link => link.targetFilePath)
const paths = async () => (await getAllNodes()).map(node => node.filePath).sort()
const lastLine = (vault: Vault, path: string) => vault.files.get(path)!.trim().split('\n').pop()

describe('a note moved outside the app', () => {
  it('keeps the links to it, and writes no note', async () => {
    const vault = await known()
    await sync(vault, v => v.move('notes/b.md', 'other/b.md'))
    expect(await paths()).toEqual(['home.md', 'notes/z.md', 'other/b.md'])
    expect(await linksTo('home.md', '[[b]]')).toEqual(['other/b.md'])
    expect(await linksTo('other/b.md', '[[home]]')).toEqual(['home.md'])
    expect(vault.calls.write).toEqual([])
    // Only the note that moved is read, not every file that is no note of ours.
    expect(new Set(vault.calls.read)).toEqual(new Set(['other/b.md']))
  })

  it.each([['known to the index', true], ['read anew', false]])('and moved again in the app, has its links corrected: an index %s', async (_name, isKnown) => {
    const move: Move = v => v.move('notes/b.md', 'other/b.md')
    let vault: Vault
    if (isKnown) await sync(vault = await known(), move)
    else {
      vault = createDiskVaultBlock(FILES)
      open.fs = vault.fs
      move(vault)
      await smartSync(vault.fs)
    }
    vault.move('other/b.md', 'last/d.md')
    await rewriteMovedPathReferencesOrch('other/b.md', 'last/d.md')
    expect(lastLine(vault, 'home.md')).toBe('[[d]] and [text](notes/b.md)')
  })
})

describe('a copy with the same uuid', () => {
  const copy: Move = v => v.put('notes/b copy.md', v.files.get('notes/b.md')!)

  it('is not where the note went, when the note goes after it', async () => {
    const vault = await known()
    await sync(vault, copy)
    expect(await linksTo('home.md', '[[b]]')).toEqual(['notes/b.md'])
    await sync(vault, v => v.remove('notes/b.md'))
    expect(await linksTo('home.md', '[[b]]')).not.toContain('notes/b copy.md')
  })

  it('does not hand its links on to the note, when the copy goes', async () => {
    const vault = await known()
    await sync(vault, copy)
    await sync(vault, v => v.put('home.md', noteText({ uuid: 'home', body: '[[b copy]]', updated: 2 })))
    expect(await linksTo('home.md', '[[b copy]]')).toEqual(['notes/b copy.md'])
    await sync(vault, v => v.remove('notes/b copy.md'))
    expect(await linksTo('home.md', '[[b copy]]')).not.toContain('notes/b.md')
  })

  it('is told from the note when both are new and the note is gone: neither is taken', async () => {
    const vault = await known()
    const text = vault.files.get('notes/b.md')!
    vault.remove('notes/b.md')
    vault.put('notes/one.md', text)
    vault.put('notes/two.md', text)
    const outcome = await syncChangedPaths([{ kind: 'unlink', path: 'notes/b.md' }, { kind: 'add', path: 'notes/one.md' }, { kind: 'add', path: 'notes/two.md' }], vault.fs)
    expect(outcome).toEqual({ status: 'synced', changedSomething: true })
    expect(await linksTo('home.md', '[[b]]')).toEqual(['notes/b.md'])
  })
})

it('follows a folder of 60 notes with one walk, and reads no other file', async () => {
  const many = Array.from({ length: 60 }, (_, at) => `n${at}.md`)
  const vault = await known({
    ...FILES,
    ...Object.fromEntries(many.map((name, at) => [`old/${name}`, noteText({ uuid: `n${at}`, body: `[[n${(at + 1) % 60}]]` })])),
  })
  await sync(vault, v => many.forEach(name => v.move(`old/${name}`, `new/${name}`)))
  expect(vault.calls.walk).toBe(1)
  expect(vault.calls.read.every(path => path.startsWith('new/'))).toBe(true)
  expect(vault.calls.read).toHaveLength(60)
  expect((await getAllLinks()).filter(link => link.targetFilePath.startsWith('old/') || link.sourceFilePath.startsWith('old/'))).toEqual([])
  expect((await paths()).filter(path => path.startsWith('new/'))).toHaveLength(60)
})
