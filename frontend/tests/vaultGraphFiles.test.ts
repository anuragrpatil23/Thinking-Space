import { resetVaultCacheBlock, createDiskVaultBlock, noteText } from './helpers/syncVaultBlock'
import '@/services/orchestrators/vaultGraphOrch'
import '@/services/orchestrators/vaultSyncOrch'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Where the graph's notes come from: the index once a sync has listed the vault, the vault itself before that.

type Vault = ReturnType<typeof createDiskVaultBlock>
const files = { 'one.md': noteText({ uuid: 'u1', body: 'See [[two]]' }), 'two.md': noteText({ uuid: 'u2' }), 'code/a.ts': 'export const a = 1\n' }

/** The app as it is just after it opened: a new start keeps the index and nothing else. */
async function openApp(vault: Vault) {
  vi.resetModules()
  const { setVaultFSInstance } = await import('@/services/lego_blocks/integrations/fsBlock')
  setVaultFSInstance(vault.fs)
  const { smartSync } = await import('@/services/orchestrators/vaultSyncOrch')
  const { loadVaultGraph } = await import('@/services/orchestrators/vaultGraphOrch')
  const { deleteDb } = await import('@/services/lego_blocks/integrations/dbBlock')
  forget = deleteDb
  const asked: string[][] = []
  const walk = vault.fs.walkVault
  vault.fs.walkVault = async (extensions = ['.md']) => { asked.push(extensions); return (await walk(extensions)).map(entry => ({ ...entry, ctime: 1000 })) }
  const nodes = async (force = false) => (await loadVaultGraph({ force })).nodes.map(node => node.id).sort()
  return { sync: () => smartSync(vault.fs), nodes, loadVaultGraph, asked }
}
let forget: () => Promise<void>

beforeEach(resetVaultCacheBlock)
afterEach(async () => { await forget() })

describe('the files of the graph', () => {
  it('come from the vault on the first start, when there is no index yet', async () => {
    const app = await openApp(createDiskVaultBlock(files))
    expect(await app.nodes()).toEqual(['code/a.ts', 'one.md', 'two.md'])
  })

  it('come from the index after a sync: no note is asked for its date again, and none is lost', async () => {
    const app = await openApp(createDiskVaultBlock(files))
    await app.sync()
    app.asked.length = 0
    const graph = await app.loadVaultGraph()
    expect(graph.nodes.map(node => node.id).sort()).toEqual(['code/a.ts', 'one.md', 'two.md'])
    expect(app.asked.filter(extensions => extensions.includes('.md') && extensions.includes('.ts'))).toEqual([])
    // A note's age is the file's own beginning, not its last change.
    expect(graph.nodes.find(node => node.id === 'one.md')!.birthMs).toBe(1_000_000)
    await app.nodes(true)
    expect(app.asked.some(extensions => extensions.includes('.md') && extensions.includes('.ts'))).toBe(true)
  })

  it('count the notes in a folder kept out of the index, as the desktop does', async () => {
    const vault = createDiskVaultBlock({ ...files, 'kept/aside/four.md': noteText({ uuid: 'u4' }) })
    localStorage.setItem('ltm-vault-sync-excluded-prefixes', JSON.stringify(['kept/aside', 'not/there']))
    const app = await openApp(vault)
    const { listAllNotePathsOrch } = await import('@/services/orchestrators/vaultSyncOrch')
    const all = ['kept/aside/four.md', 'one.md', 'two.md']
    expect((await listAllNotePathsOrch()).sort()).toEqual(all)
    await app.sync()
    // Only the desktop can look through one folder.
    vault.fs.walkFolder = async (folder, extensions = ['.md']) => (await vault.fs.walkVault(extensions)).filter(entry => entry.path.startsWith(folder))
    expect((await listAllNotePathsOrch()).sort()).toEqual(all)
    expect(await app.nodes()).toEqual(['code/a.ts', ...all])
  })

  it('are the vault\'s own at a later start, before and after its sync', async () => {
    const vault = createDiskVaultBlock(files)
    await (await openApp(vault)).sync()
    vault.put('three.md', noteText({ uuid: 'u3' }))
    vault.move('two.md', 'moved/two.md')
    vault.remove('one.md')
    // The index still says what the last visit saw.
    expect(await (await openApp(vault)).nodes()).toEqual(['code/a.ts', 'moved/two.md', 'three.md'])
    const app = await openApp(vault)
    await app.sync()
    expect(await app.nodes()).toEqual(['code/a.ts', 'moved/two.md', 'three.md'])
  })
})
