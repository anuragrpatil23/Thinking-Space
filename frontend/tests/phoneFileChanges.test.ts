// @vitest-environment jsdom
// Rename, move, duplicate and delete on the iPhone and iPad, on a made-up vault that fails in the middle.
// Whatever fails, no file is gone or written over, and the person hears what was left. docs/contracts/DURABILITY.md.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetMoveBlock, unfinishedMovesBlock } from '@/services/lego_blocks/integrations/movedLinksJournalBlock'
import { canDeleteVaultPathsOrch, duplicateFileOrch, moveVaultPathOrch, renameVaultPathOrch, trashVaultPathOrch } from '@/services/orchestrators/fileSystemOrch'

const phone = vi.hoisted(() => ({
  files: new Map<string, string>(),
  trash: new Map<string, string>(),
  refuse: null as null | string,
  neverComes: new Set<string>(),
  arrives: new Map<string, () => void>(),
  cannotWrite: new Set<string>(),
  told: [] as string[],
}))
const ROOT = '/private/var/mobile/Library/Mobile Documents/iCloud~x/Vault'
/** The journal of moves is a real (in-memory) database, which goes on by `setImmediate`, not by the made-up clock. */
async function reached(isThere: () => boolean | Promise<boolean>): Promise<void> {
  for (let turn = 0; turn < 2_000 && !await isThere(); turn += 1) await new Promise<void>((next) => { setImmediate(next) })
}
const rel = (path: string) => decodeURIComponent(path.replace('file://', '')).replace(`${ROOT}/`, '')

vi.mock('@capacitor/filesystem', () => ({
  Directory: { Documents: 'DOCUMENTS' },
  Encoding: { UTF8: 'utf8' },
  Filesystem: {
    readdir: async ({ path }: { path: string }) => {
      const folder = rel(path) === decodeURIComponent(path.replace('file://', '')) ? '' : `${rel(path)}/`
      const names = [...phone.files.keys()].filter(name => name.startsWith(folder)).map(name => name.slice(folder.length))
      return { files: [...new Set(names.map(name => name.split('/')[0]))].map(name => ({ name, type: names.includes(name) ? 'file' : 'directory' })) }
    },
    stat: async ({ path }: { path: string }) => { if (!phone.files.has(rel(path))) throw new Error('no such file'); return { size: 1, mtime: 1, type: 'file' } },
  },
}))

// VaultWalkPlugin.swift, as it answers: a taken name is refused, and nothing is replaced.
vi.mock('@capacitor/core', () => ({
  registerPlugin: () => ({
    read: ({ path }: { path: string }) => (phone.neverComes.has(path) ? new Promise((resolve) => { phone.arrives.set(path, () => resolve({ data: phone.files.get(path)! })) }) : Promise.resolve({ data: phone.files.get(path)! })),
    move: async ({ path, newPath }: { path: string; newPath: string }) => {
      if (phone.refuse) throw new Error(phone.refuse)
      if (phone.files.has(newPath)) throw Object.assign(new Error('taken'), { code: 'EXISTS' })
      phone.files.set(newPath, phone.files.get(path)!)
      phone.files.delete(path)
    },
    copy: async ({ path, newPath }: { path: string; newPath: string }) => {
      if (phone.refuse) throw new Error(phone.refuse)
      phone.files.set(newPath, phone.files.get(path)!)
    },
    trash: async ({ path }: { path: string }) => {
      if (phone.refuse) throw new Error(phone.refuse)
      phone.trash.set(`/trash/${path}`, phone.files.get(path)!)
      phone.files.delete(path)
      return { trashedAt: `/trash/${path}` }
    },
    untrash: async ({ path, trashedAt }: { path: string; trashedAt: string }) => { phone.files.set(path, phone.trash.get(trashedAt)!); phone.trash.delete(trashedAt) },
  }),
}))

const { CapacitorVaultFS } = await import('@/services/lego_blocks/integrations/capacitorVaultFsBlock')
// Its own way of writing has its own test (phoneFileWrite.test.ts).
class Vault extends CapacitorVaultFS {
  async write(path: string, data: string): Promise<void> {
    if (phone.cannotWrite.has(path)) throw new Error('no room')
    phone.files.set(path, data)
  }
}
const vault = { now: new Vault(ROOT) }
vi.mock('@/services/lego_blocks/integrations/fsBlock', () => ({ getVaultFS: () => vault.now, isElectron: () => false, isCapacitorNative: () => true }))
vi.mock('@/services/lego_blocks/units/debugLogBlock', async load => ({ ...await load<object>(), tellFailureBlock: (words: string) => { phone.told.push(words) } }))
vi.mock('@/services/orchestrators/vaultSyncOrch', () => ({ syncSingleFile: async () => {} }))
vi.mock('@/services/lego_blocks/integrations/vaultNoteIndexerBlock', () => ({ setCachedFilePaths: () => {} }))
const linkers = ['one.md', 'two.md']
vi.mock('@/services/lego_blocks/integrations/dbBlock', () => ({
  getBacklinksForPathPrefix: async () => linkers.map(sourceFilePath => ({ sourceFilePath })),
  getLinkingNotesUnderPath: async () => [],
  getVaultAssetIndexRecords: async () => [],
  getVaultFileIndexPaths: async () => [...phone.files.keys()],
  updateLinkSourcePaths: async () => {},
  updateLinkTargets: async () => {},
}))

const all = () => Object.fromEntries([...phone.files].sort())
const settle = async () => { for (let i = 0; i < 40; i++) await Promise.resolve() }
beforeEach(async () => {
  vi.useRealTimers()
  for (const { id } of await unfinishedMovesBlock()) await forgetMoveBlock(id)
  vault.now = new Vault(ROOT)
  phone.files = new Map([['a.md', 'A'], ['b.md', 'B'], ['one.md', 'see [[a]]'], ['two.md', 'and [[a]]'], ['in/x.md', 'X']])
  phone.trash.clear(); phone.neverComes.clear(); phone.arrives.clear(); localStorage.clear(); phone.cannotWrite.clear()
  phone.refuse = null; phone.told = []
})

describe('rename and move', () => {
  it('the file has its new name, and the notes that link to it say so', async () => {
    expect(await renameVaultPathOrch('a.md', 'new.md')).toBe('new.md')
    await vi.waitFor(() => expect(phone.files.get('two.md')).toBe('and [[new]]'))
    expect(all()).toEqual({ 'new.md': 'A', 'b.md': 'B', 'one.md': 'see [[new]]', 'two.md': 'and [[new]]', 'in/x.md': 'X' })
    expect(phone.told).toEqual([])
  })

  it('never over another file, nor beside one that differs only in its capitals', async () => {
    const before = all()
    await expect(renameVaultPathOrch('a.md', 'b.md')).rejects.toThrow('already exists')
    await expect(renameVaultPathOrch('a.md', 'B.md')).rejects.toThrow('already exists')
    phone.files.set('in/A.md', 'other')
    await expect(moveVaultPathOrch('a.md', 'in')).rejects.toThrow('already exists')
    phone.files.delete('in/A.md')
    expect(all()).toEqual(before)
    expect(await renameVaultPathOrch('a.md', 'A.md')).toBe('A.md') // its own capitals may change
    await vi.waitFor(() => expect(phone.files.get('two.md')).toBe('and [[A]]'))
  })

  it('refused in the middle, everything is as it was', async () => {
    const before = all()
    phone.refuse = 'The disk is full'
    await expect(renameVaultPathOrch('a.md', 'new.md')).rejects.toThrow('The disk is full')
    await expect(moveVaultPathOrch('a.md', 'in')).rejects.toThrow('The disk is full')
    await expect(duplicateFileOrch('a.md')).rejects.toThrow('The disk is full')
    await expect(trashVaultPathOrch('a.md')).rejects.toThrow('The disk is full')
    await settle()
    expect(all()).toEqual(before)
  })

  it('a linking note that does not come from iCloud, or cannot be written, is named; the rename stands and it is whole', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    phone.neverComes.add('one.md')
    phone.cannotWrite.add('two.md')
    expect(await renameVaultPathOrch('a.md', 'new.md')).toBe('new.md') // not waited for
    await reached(() => phone.arrives.has('one.md'))
    await vi.advanceTimersByTimeAsync(11_000)
    expect(phone.told).toHaveLength(1)
    expect(phone.told[0]).toContain('one.md')
    expect(phone.told[0]).toContain('two.md')
    expect(all()).toEqual({ 'new.md': 'A', 'b.md': 'B', 'one.md': 'see [[a]]', 'two.md': 'and [[a]]', 'in/x.md': 'X' })
    phone.neverComes.clear()
    phone.arrives.get('one.md')!()
    await vi.advanceTimersByTimeAsync(2_000)
    await reached(() => phone.files.get('one.md') === 'see [[new]]')
  })
})

it('a linking note iCloud brings later is mended when it is here', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  phone.neverComes.add('one.md')
  await renameVaultPathOrch('a.md', 'new.md')
  await reached(() => phone.arrives.has('one.md'))
  await vi.advanceTimersByTimeAsync(11_000)
  await reached(async () => (await unfinishedMovesBlock())[0]?.isLate === true)
  expect(phone.told).toHaveLength(1)
  expect(phone.files.get('two.md')).toBe('and [[new]]')
  expect(await unfinishedMovesBlock()).toHaveLength(1) // still owed, also after a start
  phone.neverComes.clear()
  phone.arrives.get('one.md')!()
  await vi.advanceTimersByTimeAsync(2_000)
  await reached(async () => (await unfinishedMovesBlock()).length === 0)
  expect(phone.files.get('one.md')).toBe('see [[new]]')
  expect(await unfinishedMovesBlock()).toHaveLength(0)
  expect(phone.told).toHaveLength(1)
})

it('a duplicate stands beside the first', async () => {
  const copy = await duplicateFileOrch('a.md')
  expect(phone.files.get(copy)).toBe('A')
  expect(phone.files.get('a.md')).toBe('A')
})

describe('delete', () => {
  it('goes to the Trash and comes back', async () => {
    const before = all()
    const undo = await trashVaultPathOrch('a.md')
    expect(phone.files.has('a.md')).toBe(false)
    await undo!()
    expect(all()).toEqual(before)
  })

  it('is not there for a vault on the device itself, which has no Trash', async () => {
    expect(canDeleteVaultPathsOrch()).toBe(true)
    vault.now = new Vault('LTM-Vault')
    expect(canDeleteVaultPathsOrch()).toBe(false)
    await expect(trashVaultPathOrch('a.md')).rejects.toThrow('nothing was deleted')
  })
})
