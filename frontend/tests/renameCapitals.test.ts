// @vitest-environment jsdom
// A name of which only the capitals change, on the desktop. A Mac's disk takes the two names for one, and
// answers "it is there" for the new one, because it finds the file itself.
import 'fake-indexeddb/auto'
import { beforeEach, expect, it, vi } from 'vitest'
import { ElectronVaultFS } from '@/services/lego_blocks/integrations/electronVaultFsBlock'
import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { STORAGE_KEYS } from '@/services/lego_blocks/units/storageKeyBlock'
import { renameVaultPathOrch } from '@/services/orchestrators/fileSystemOrch'

// The links to it are changed afterwards, and have tests of their own: here that ran on after the test's window was gone
vi.mock('@/services/orchestrators/movedPathReferencesOrch', async original => ({
  ...await original<object>(),
  moveWithLinksOrch: async (_from: string, _to: string, move: () => Promise<unknown>) => { await move(); return { mended: Promise.resolve() } },
}))

const disk = { names: [] as string[], tellsCapitalsApart: false }
const found = (path: string) => disk.names.find(name => (disk.tellsCapitalsApart ? name === path : name.toLowerCase() === path.toLowerCase()))
const rename = vi.fn(async (_root: string, from: string, to: string) => {
  disk.names = [...disk.names.filter(name => name !== found(from)), to]
})

beforeEach(() => {
  rename.mockClear()
  localStorage.setItem(STORAGE_KEYS.vaultRoot, '/vault')
  Object.assign(window, { electronAPI: {
    isElectron: true,
    stat: async (_root: string, path: string) => {
      if (path !== '' && !found(path)) throw new Error(`ENOENT: no such file or directory, stat '${path}'`)
      return { size: 1, mtime: 1 }
    },
    exists: async (_root: string, path: string) => found(path) !== undefined,
    list: async () => ({ files: disk.names, folders: [] }),
    rename,
  } })
  setVaultFSInstance(new ElectronVaultFS('/vault'))
})

it('is changed', async () => {
  Object.assign(disk, { names: ['meeting.md', 'other.md'], tellsCapitalsApart: false })
  expect(await renameVaultPathOrch('meeting.md', 'Meeting.md')).toBe('Meeting.md')
  expect(disk.names.sort()).toEqual(['Meeting.md', 'other.md'])
})

it('never goes over another file, on a disk that tells the two apart', async () => {
  Object.assign(disk, { names: ['meeting.md', 'Meeting.md'], tellsCapitalsApart: true })
  await expect(renameVaultPathOrch('meeting.md', 'Meeting.md')).rejects.toThrow('already exists')
  expect(rename).not.toHaveBeenCalled()
})

it('nor does any other name that is taken', async () => {
  Object.assign(disk, { names: ['meeting.md', 'other.md'], tellsCapitalsApart: false })
  await expect(renameVaultPathOrch('meeting.md', 'Other.md')).rejects.toThrow('already exists')
  expect(rename).not.toHaveBeenCalled()
})
