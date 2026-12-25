import { resetVaultCacheBlock, createDiskVaultBlock, noteText } from './helpers/syncVaultBlock'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  deleteDb,
  getAllLinks,
  getNodeByPath,
  getNodeCount,
  upsertNode,
  upsertVaultFileIndexEntry,
} from '@/services/lego_blocks/integrations/dbBlock'
import { frontmatterToRecord } from '@/services/lego_blocks/integrations/nodeRecordBlock'
import { parseNote } from '@/services/lego_blocks/units/yamlNoteBlock'
import { fullSync, getLastSyncTimestamp, smartSync, syncSingleFile } from '@/services/orchestrators/vaultSyncOrch'

// How many files a sync reads when the app comes back to the front. On a phone every
// read is a trip over the bridge, and a rebuild of a big vault takes minutes.

// The stand-in database gets slower with every note it holds, so a vault has no more
// than what it shows needs: three batches of reads (16 files each on the desktop) and
// many more files than may stay without an answer (8) before a sync gives up. Only what is
// closed after notes were written has more than one batch of those.
const NOTES = 40
const WRITTEN_AT_ONCE = 200
/** So many are read ahead of the one being handled. */
const READ_AHEAD = 64
const MANY_NOTES = WRITTEN_AT_ONCE + READ_AHEAD + 40
type Vault = ReturnType<typeof createDiskVaultBlock>

const bigVault = (notes = NOTES): Vault => createDiskVaultBlock(Object.fromEntries([
  ...Array.from({ length: notes }, (_, i) =>
    [`notes/n${i}.md`, noteText({ uuid: `u${i}`, title: `Note ${i}`, body: `See [[n${(i + 1) % notes}]]` })]),
  ['plain.md', 'No frontmatter'],
]))
const FILES = NOTES + 1

/** The app coming back: what the sync read, and what it said. */
async function comeBack(vault: Vault) {
  vault.resetCalls()
  const result = await smartSync(vault.fs)
  return { read: [...vault.calls.read], result }
}

/** Reads never answer after the first `count`: a sync the system stopped halfway. */
function stopReadsAfter(vault: Vault, count: number): { stopped: Promise<void>; resume: () => void } {
  const read = vault.fs.read
  let left = count
  let sayStopped: () => void
  const stopped = new Promise<void>(resolve => { sayStopped = resolve })
  const waiting: (() => void)[] = []
  let open = false
  vault.fs.read = async (path) => {
    if (!open && left-- <= 0) {
      sayStopped()
      await new Promise<void>(resolve => { waiting.push(resolve) })
    }
    return read(path)
  }
  return { stopped, resume: () => { open = true; waiting.forEach(go => go()) } }
}

beforeEach(resetVaultCacheBlock)
afterEach(async () => {
  vi.unstubAllGlobals()
  await deleteDb()
})

describe('coming back after a sync that finished', () => {
  it('reads nothing when nothing changed', async () => {
    const vault = bigVault()
    await smartSync(vault.fs)
    expect((await comeBack(vault)).read).toEqual([])
  })

  it('goes through the rows once a week, not at every return, and reads the file list once', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      const vault = bigVault()
      await smartSync(vault.fs)
      await comeBack(vault) // the week begins
      const steps = vi.spyOn(IDBIndex.prototype, 'openKeyCursor')
      const lists = vi.spyOn(IDBObjectStore.prototype, 'getAll')
      await comeBack(vault)
      expect(steps.mock.contexts.filter(index => (index as IDBIndex).name === 'filePath')).toEqual([])
      expect(lists.mock.contexts.filter(store => (store as IDBObjectStore).name === 'files')).toHaveLength(1)

      // The app was ended after a save had written the row and before the file list: then the file went.
      await upsertNode(frontmatterToRecord(parseNote(noteText({ uuid: 'left', title: 'Left' }))!.frontmatter, 'left.md', ''))
      await comeBack(vault)
      expect(await getNodeByPath('left.md')).toBeTruthy()
      vi.setSystemTime(Date.now() + 8 * 24 * 60 * 60 * 1000)
      await comeBack(vault)
      expect(await getNodeByPath('left.md')).toBeFalsy()
      expect(await getNodeCount()).toBe(NOTES)
    } finally {
      vi.restoreAllMocks()
      vi.useRealTimers()
    }
  })

  it('reads nothing when a file\'s time comes back a fraction of a millisecond off', async () => {
    const vault = bigVault()
    await smartSync(vault.fs)
    const walk = vault.fs.walkVault
    vault.fs.walkVault = async (extensions) =>
      (await walk(extensions)).map(entry => ({ ...entry, mtime: entry.mtime + 0.0007 }))
    expect((await comeBack(vault)).read).toEqual([])
  })

  it('reads only the file that could not be read, and says so until it can', async () => {
    const vault = bigVault()
    vault.failReads.add('notes/n7.md')
    expect((await smartSync(vault.fs)).errors).toHaveLength(1)

    for (let i = 0; i < 2; i++) {
      const back = await comeBack(vault)
      expect(back.read).toEqual(['notes/n7.md'])
      expect(back.result.errors.map(e => e.path)).toEqual(['notes/n7.md'])
    }

    vault.failReads.clear()
    const back = await comeBack(vault)
    expect(back.read).toEqual(['notes/n7.md'])
    expect(back.result.errors).toEqual([])
    expect(await getNodeByPath('notes/n7.md')).toBeTruthy()
    expect((await comeBack(vault)).read).toEqual([])
    expect(await getNodeCount()).toBe(NOTES)
  })

  it('reads only the note whose key belongs to another one', async () => {
    vi.stubGlobal('window', new EventTarget()) // the conflict is also said in the debug panel
    const vault = bigVault()
    vault.put('zz.md', noteText({ uuid: 'other', key: 'u7' }))
    expect((await smartSync(vault.fs)).errors).toMatchObject([{ path: 'zz.md', keyConflict: true }])
    const back = await comeBack(vault)
    expect(back.read).toEqual(['zz.md'])
    expect(back.result.errors).toMatchObject([{ path: 'zz.md', keyConflict: true }])
  })

  it('still finds an edit, a new file and a deleted file beside one that fails', async () => {
    const vault = bigVault()
    vault.failReads.add('notes/n7.md')
    await smartSync(vault.fs)
    vault.put('notes/n1.md', noteText({ uuid: 'u1', title: 'Edited', updated: 2 }))
    vault.put('new.md', noteText({ uuid: 'new' }))
    vault.remove('notes/n2.md')

    expect((await comeBack(vault)).read.sort()).toEqual(['new.md', 'notes/n1.md', 'notes/n7.md'])
    expect((await getNodeByPath('notes/n1.md'))?.title).toBe('Edited')
    expect(await getNodeByPath('new.md')).toBeTruthy()
    expect(await getNodeByPath('notes/n2.md')).toBeUndefined()
  })

  it('finds an edit made while the app was closed that left updated_at as it was', async () => {
    const task = (status: string) => `---\nuuid: t\nkey: t\ntitle: Task\ntype: task\nstatus: ${status}\nupdated_at: "2026-01-01T00:00:00Z"\n---\n`
    const vault = createDiskVaultBlock({ 'notes/t.md': task('active') })
    await smartSync(vault.fs)
    vault.put('notes/t.md', task('completed'))
    await comeBack(vault)
    expect((await getNodeByPath('notes/t.md'))?.status).toBe('completed')
  })

  it('leaves notes that were only touched as they are in the index', async () => {
    const vault = createDiskVaultBlock({ 'notes/a.md': noteText({ uuid: 'a', body: '[[b]]' }), 'notes/b.md': noteText({ uuid: 'b' }), 'plain.md': 'See [[a]]' })
    await smartSync(vault.fs)
    const before = [await getNodeByPath('notes/a.md'), await getAllLinks()]
    for (const [path, text] of [...vault.files]) vault.put(path, text)
    const { read, result } = await comeBack(vault)
    expect([read.length, result.parsedNodes, result.skippedFiles]).toEqual([3, 0, 3])
    expect([await getNodeByPath('notes/a.md'), await getAllLinks()]).toEqual(before)
    expect((await comeBack(vault)).read).toEqual([])
  })

  it('finds a change that iCloud brought in late, with a time before the last sync', async () => {
    const vault = bigVault()
    await smartSync(vault.fs)
    const before = getLastSyncTimestamp() - 500
    vault.put('notes/n1.md', noteText({ uuid: 'u1', title: 'From the Mac', updated: 2 }), before)
    vault.put('late.md', noteText({ uuid: 'late' }), before)

    expect((await comeBack(vault)).read.sort()).toEqual(['late.md', 'notes/n1.md'])
    expect((await getNodeByPath('notes/n1.md'))?.title).toBe('From the Mac')
    expect(await getNodeByPath('late.md')).toBeTruthy()
  })
})

describe('coming back while the first full sync is running', () => {
  it('waits for it, and reads no file twice', async () => {
    const vault = bigVault()
    const stop = stopReadsAfter(vault, NOTES / 2)
    const launch = smartSync(vault.fs)
    await stop.stopped
    const back = smartSync(vault.fs)
    const again = smartSync(vault.fs)
    stop.resume()
    await Promise.all([launch, back, again])

    expect(vault.calls.read).toHaveLength(FILES)
    // One walk for the launch and one for both returns: a file may have changed since the first.
    expect(vault.calls.walk).toBe(2)
    expect(await getNodeCount()).toBe(NOTES)
  })
})

describe('a file that never answers', () => {
  /** Waiting for a file ends at once instead of after 15 seconds. */
  const limitsPassAtOnce = () => {
    const real = globalThis.setTimeout
    vi.stubGlobal('setTimeout', (run: () => void, ms?: number) => real(run, ms === 15_000 ? 50 : ms))
  }

  it('does not hold up the sync or the next one, and is the only file tried again', async () => {
    limitsPassAtOnce()
    const vault = bigVault()
    const read = vault.fs.read
    vault.fs.read = path => path === 'notes/n7.md' ? (vault.calls.read.push(path), new Promise(() => {})) : read(path)

    expect((await smartSync(vault.fs)).errors.map(e => e.path)).toEqual(['notes/n7.md'])
    expect(await getNodeCount()).toBe(NOTES - 1)
    for (let i = 0; i < 2; i++) {
      const back = await comeBack(vault)
      expect(back.read).toEqual(['notes/n7.md'])
      expect(back.result.errors.map(e => e.path)).toEqual(['notes/n7.md'])
    }

    vault.fs.read = read
    expect((await comeBack(vault)).result.errors).toEqual([])
    expect(await getNodeCount()).toBe(NOTES)
  })

  it('one that is slow to come from iCloud does not keep the other files waiting', async () => {
    const vault = bigVault()
    const read = vault.fs.read
    let bring = () => {}
    const brought = new Promise<void>(resolve => { bring = resolve })
    let others = 0
    vault.fs.read = async path => {
      if (path === 'notes/n0.md') await brought
      else if (++others === NOTES) bring() // it comes only when every other file has been asked for
      return read(path)
    }
    expect((await smartSync(vault.fs)).errors).toEqual([])
    expect(await getNodeCount()).toBe(NOTES)
  })

  it('leaves the rest for the next sync when many do not answer', async () => {
    limitsPassAtOnce()
    const vault = bigVault()
    const read = vault.fs.read
    vault.fs.read = path => { vault.calls.read.push(path); return new Promise(() => {}) }
    expect((await smartSync(vault.fs)).errors).toHaveLength(FILES)
    expect(vault.calls.read.length).toBeLessThan(25) // 16 at once, then one for each given up before the last

    vault.fs.read = read
    expect((await comeBack(vault)).result.errors).toEqual([])
    expect(await getNodeCount()).toBe(NOTES)
    expect(await getAllLinks()).toHaveLength(NOTES)
  })

  it('does not keep the files behind it from being read, sync after sync', async () => {
    limitsPassAtOnce()
    const vault = bigVault()
    const read = vault.fs.read
    // The first in the list, and enough of them to end a sync.
    const stuck = new Set(Array.from({ length: 16 }, (_, i) => `notes/n${i}.md`))
    vault.fs.read = path => stuck.has(path) ? new Promise(() => {}) : read(path)
    for (let i = 0; i < 3; i++) await smartSync(vault.fs)
    expect(await getNodeCount()).toBe(NOTES - stuck.size)
    expect(await getNodeByPath(`notes/n${NOTES - 1}.md`)).toBeTruthy()
  })

  it('cannot bring back an old version, by answering late or by keeping others waiting', async () => {
    limitsPassAtOnce()
    const vault = bigVault()
    const read = vault.fs.read
    let answerLate = () => {}
    let sayStuck = () => {}
    const stuck = new Promise<void>(resolve => { sayStuck = resolve })
    vault.fs.read = async (path) => {
      const text = await read(path)
      if (path !== 'notes/n7.md') return text
      return new Promise(resolve => { answerLate = () => resolve(text); sayStuck() })
    }
    const sync = smartSync(vault.fs)
    await stuck
    vault.fs.read = read
    // Both files are saved while the sync waits: one it has read already, one it waits for.
    for (const i of [6, 7]) {
      vault.put(`notes/n${i}.md`, noteText({ uuid: `u${i}`, title: 'Newer', updated: 2 }))
      await syncSingleFile(`notes/n${i}.md`, vault.fs)
    }
    await sync
    answerLate()
    await new Promise(resolve => setTimeout(resolve, 20))

    for (const i of [6, 7]) expect((await getNodeByPath(`notes/n${i}.md`))?.title).toBe('Newer')
    await comeBack(vault)
    for (const i of [6, 7]) expect((await getNodeByPath(`notes/n${i}.md`))?.title).toBe('Newer')
    expect(await getNodeCount()).toBe(NOTES)
  })
})

describe('the app was closed in the middle of a full sync', () => {
  /** A start of the app: the same disk and cache, with nothing in memory from the start before. */
  async function startApp() {
    vi.resetModules()
    return {
      db: await import('@/services/lego_blocks/integrations/dbBlock'),
      sync: await import('@/services/orchestrators/vaultSyncOrch'),
    }
  }

  it('goes on from what it has, and ends with every note and link', async () => {
    const vault = bigVault(MANY_NOTES)
    const read = vault.fs.read
    const stop = stopReadsAfter(vault, WRITTEN_AT_ONCE + READ_AHEAD + 20)
    void (await startApp()).sync.smartSync(vault.fs)
    await stop.stopped
    vault.fs.read = read

    const { db, sync } = await startApp()
    try {
      vault.resetCalls()
      expect((await sync.smartSync(vault.fs)).errors).toEqual([])
      // The notes that were written are not read again.
      expect(vault.calls.read.length).toBeLessThanOrEqual((MANY_NOTES + 1) - WRITTEN_AT_ONCE)

      expect(await db.getNodeCount()).toBe(MANY_NOTES)
      const sources = (await db.getAllLinks()).map(link => link.sourceFilePath)
      expect(sources).toHaveLength(MANY_NOTES)
      expect(new Set(sources).size).toBe(MANY_NOTES)

      vault.resetCalls()
      await sync.smartSync(vault.fs)
      expect(vault.calls.read).toEqual([])
    } finally {
      await db.deleteDb()
    }
  })
})

describe('an index left by an older version of the app', () => {
  it('is rebuilt once when its last full sync had failed', async () => {
    const vault = bigVault()
    // That version listed the failed file as seen and set the last-sync time to 0.
    await fullSync(vault.fs)
    localStorage.setItem('thinkingspace:vaultIndexTrusted', '1')
    localStorage.removeItem('thinkingspace:lastSyncTimestamp')
    await upsertVaultFileIndexEntry({ path: 'notes/n7.md', mtime: 1, size: 1 })

    expect((await comeBack(vault)).read).toHaveLength(FILES)
    expect((await comeBack(vault)).read).toEqual([])
    expect(await getAllLinks()).toHaveLength(NOTES)
  })
})
