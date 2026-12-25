// @vitest-environment jsdom
// "There is no such file" is only said when it is certain, on all three
// backends; and a first write still works on each. docs/contracts/DURABILITY.md.

import { beforeEach, describe, expect, it, vi } from 'vitest'

const phone = vi.hoisted(() => ({ files: new Map<string, string>(), answers: true, saysMissing: false }))
vi.mock('@capacitor/core', async original => {
  const looks = (await import('./helpers/madeUpPhoneBlock')).madeUpLooksBlock(() => {
    if (!phone.answers) throw new Error('The operation couldn’t be completed.')
    return phone.files
  })
  return {
    ...await original<object>(),
    registerPlugin: () => ({
      ...looks,
      read: async ({ root, path }: { root: string; path: string }) => {
        if (phone.saysMissing) throw Object.assign(new Error(`Cannot read ${path}`), { code: 'NOT_THERE' })
        if (!phone.answers || !phone.files.has(`${root}/${path}`)) throw new Error(`Cannot read ${path}`)
        return { data: phone.files.get(`${root}/${path}`) }
      },
      write: async ({ root, path, data }: { root: string; path: string; data: string }) => { phone.files.set(`${root}/${path}`, data) },
    }),
  }
})

import { BrowserVaultFS } from '@/services/lego_blocks/integrations/browserVaultFsBlock'
import { CapacitorVaultFS } from '@/services/lego_blocks/integrations/capacitorVaultFsBlock'
import { ElectronVaultFS } from '@/services/lego_blocks/integrations/electronVaultFsBlock'
import { readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'

const PATH = 'log/2026/a.md'

describe('on the phone', () => {
  const vault = () => new CapacitorVaultFS('vault')
  beforeEach(() => { phone.files.clear(); phone.answers = true; phone.saysMissing = false })

  it('says no for a file, a folder or a whole vault that is not there yet, and the first write works', async () => {
    expect(await readIfThereBlock(vault(), PATH)).toBeNull()
    await vault().write(PATH, 'one')
    expect(await readIfThereBlock(vault(), PATH)).toBe('one')
    expect(await readIfThereBlock(vault(), 'log/2026/b.md')).toBeNull()
    await vault().create('log/b.md', 'two')
    expect(await vault().read('log/b.md')).toBe('two')
  })
  it('asks no second time when the shell has looked for it already', async () => {
    phone.saysMissing = true
    phone.answers = false // the second question would fail
    expect(await readIfThereBlock(vault(), PATH)).toBeNull()
  })
  it('does not say no when nothing answers, and creates nothing then', async () => {
    await vault().write(PATH, 'one')
    phone.answers = false
    await expect(readIfThereBlock(vault(), PATH)).rejects.toThrow()
    await expect(vault().create(PATH, 'new')).rejects.toThrow()
    phone.answers = true
    expect(await vault().read(PATH)).toBe('one')
  })
  it('does not say no for a file iCloud has not downloaded', async () => {
    await vault().write(PATH, 'one')
    phone.files.delete(`vault/${PATH}`)
    phone.files.set('vault/log/2026/.a.md.icloud', '')
    await expect(readIfThereBlock(vault(), PATH)).rejects.toThrow()
  })
})

describe('on the desktop', () => {
  const fail = (message: string) => async () => { throw new Error(`Error invoking remote method 'vault:read': ${message}`) }
  const vault = (read: () => Promise<string>, there = false, list: () => Promise<unknown> = async () => ({ files: [], folders: [] })) => {
    (window as unknown as { electronAPI: unknown }).electronAPI = { read, list, exists: async () => there }
    return new ElectronVaultFS('/vault')
  }
  it('says no only for a file the system says is not there', async () => {
    expect(await readIfThereBlock(vault(fail("Error: ENOENT: no such file or directory, stat '/vault/a.md'")), 'a.md')).toBeNull()
    // `exists` answers no for these too: it only tries whether the file can be reached.
    for (const why of ['Error: EACCES: permission denied', 'Error: EIO: i/o error, read', 'Error: ETIMEDOUT: connection timed out, read']) {
      await expect(readIfThereBlock(vault(fail(why)), 'a.md')).rejects.toThrow(why)
    }
  })
  it('does not say no while the disk with the whole vault is gone', async () => {
    const gone = fail("Error: ENOENT: no such file or directory, scandir '/vault'")
    await expect(readIfThereBlock(vault(gone, false, gone), 'a.md')).rejects.toThrow("scandir '/vault'")
  })
})

describe('in the browser', () => {
  const named = (name: string) => Object.assign(new Error(name), { name })
  const vault = (error: Error, root: () => AsyncGenerator = async function* () {}) => new BrowserVaultFS({ entries: root, getFileHandle: async () => { throw error }, getDirectoryHandle: async () => { throw error } } as unknown as FileSystemDirectoryHandle)
  it('says no only for a file the browser says is not there', async () => {
    expect(await readIfThereBlock(vault(named('NotFoundError')), PATH)).toBeNull()
    await expect(readIfThereBlock(vault(named('NotAllowedError')), PATH)).rejects.toThrow('NotAllowedError')
    await expect(readIfThereBlock(vault(named('NotFoundError'), () => ({ [Symbol.asyncIterator]() { return this }, next: async () => { throw named('NotFoundError') } }) as unknown as AsyncGenerator), PATH)).rejects.toThrow('NotFoundError')
  })
})
