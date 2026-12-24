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

  it('leave out what a tab\'s syncs write, before and after a sync, and keep the notes beside it', async () => {
    const { addSyncExcludedPathPrefix } = await import('@/services/lego_blocks/units/vaultSyncExclusionsBlock')
    addSyncExcludedPathPrefix('trade', ['gaps/**/*.md'])
    const app = await openApp(createDiskVaultBlock({ ...files, 'trade/feed/today.md': noteText({ uuid: 'u4' }), 'trade/gaps/zlum/first.md': noteText({ uuid: 'u5' }) }))
    const all = ['code/a.ts', 'one.md', 'trade/gaps/zlum/first.md', 'two.md']
    expect(await app.nodes(true)).toEqual(all)
    await app.sync()
    expect(await app.nodes(true)).toEqual(all)
    expect(await app.nodes()).toEqual(all)
  })

  it('say when the AI sessions could not be read, and that graph is not kept for the next visit', async () => {
    const app = await openApp(createDiskVaultBlock(files))
    const activity = await import('@/services/lego_blocks/integrations/aiActivityCacheBlock')
    const load = vi.spyOn(activity, 'loadAiActivity').mockRejectedValueOnce(new Error('Operation timed out')).mockResolvedValueOnce({ sessions: [], reparsed: 0 } as never)
    expect(await app.loadVaultGraph()).toMatchObject({ sessionsUnread: true })
    expect((await app.loadVaultGraph()).sessionsUnread).toBeUndefined()
    expect(load).toHaveBeenCalledTimes(2)
    load.mockRestore()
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
