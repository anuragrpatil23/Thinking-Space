// @vitest-environment jsdom
// Writing a note on the phone, where a rename may refuse to replace a file.
// Whatever fails, the old text or the new one is there. docs/contracts/DURABILITY.md.

import { beforeEach, expect, it, vi } from 'vitest'

const phone = vi.hoisted(() => ({ files: new Map<string, string>(), renames: 0, failRenames: [] as number[], listing: true }))
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Documents: 'DOCUMENTS' },
  Encoding: { UTF8: 'utf8' },
  Filesystem: {
    writeFile: async ({ path, data }: { path: string; data: string }) => { phone.files.set(path, data) },
    readFile: async ({ path }: { path: string }) => {
      if (!phone.files.has(path)) throw new Error('no such file')
      return { data: phone.files.get(path) }
    },
    deleteFile: async ({ path }: { path: string }) => { if (!phone.files.delete(path)) throw new Error('no such file') },
    readdir: async ({ path }: { path: string }) => {
      if (!phone.listing) throw new Error('no answer')
      return { files: [...phone.files.keys()].filter(name => name.startsWith(`${path}/`)).map(name => ({ name: name.slice(path.length + 1) })) }
    },
    rename: async ({ from, to }: { from: string; to: string }) => {
      phone.renames += 1
      if (phone.failRenames.includes(phone.renames)) throw new Error('refused')
      if (phone.files.has(to)) throw new Error('already exists')
      phone.files.set(to, phone.files.get(from)!)
      phone.files.delete(from)
    },
  },
}))

const { CapacitorVaultFS } = await import('@/services/lego_blocks/integrations/fsBlock')
const texts = () => [...phone.files.values()]
const vault = () => new CapacitorVaultFS('vault')

beforeEach(() => { phone.files.clear(); phone.renames = 0; phone.failRenames = []; phone.listing = true })

it('replaces a note and leaves nothing beside it', async () => {
  await vault().write('notes/a.md', 'old')
  await vault().write('notes/a.md', 'new')
  expect(texts()).toEqual(['new'])
})

it('loses neither text, whichever step is refused', async () => {
  for (const failing of [[2, 3], [3], [3, 4], [2, 3, 4, 5], [4], [4, 5], [2, 4, 5], [2, 4, 5, 6]]) {
    phone.files.clear(); phone.renames = 0; phone.failRenames = []
    await vault().write('notes/a.md', 'old')
    phone.failRenames = failing
    const landed = await vault().write('notes/a.md', 'new').then(() => true, () => false)
    expect(texts(), `refused: ${failing}`).toContain(landed ? 'new' : 'old')
  }
})

it('never creates a note over one the listing did not show', async () => {
  await vault().write('notes/a.md', 'old')
  phone.listing = false
  await expect(vault().create('notes/a.md', 'new')).rejects.toThrow('already exists')
  expect(texts()).toEqual(['old'])
})
