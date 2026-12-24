// @vitest-environment jsdom
// The iPhone: a note deleted on the Mac in the moment before a save puts its text there is not made again.
// The system in memory takes both ways of writing, the Filesystem plugin's and the shell's own, so the same
// test says what an app that writes through the plugin did (docs/contracts/DURABILITY.md).

import { beforeEach, expect, it, vi } from 'vitest'

import { CapacitorVaultFS } from '@/services/lego_blocks/integrations/capacitorVaultFsBlock'
import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { readMarkdownDocument, saveMarkdownDocument } from '@/services/orchestrators/markdownDocumentsOrch'

const phone = vi.hoisted(() => {
  const files = new Map<string, string>()
  const need = (path: string) => { if (!files.has(path)) throw new Error(`The file “${path}” doesn’t exist.`) }
  return { files, need, beforeSwap: (_path: string) => {} }
})
vi.mock('@capacitor/core', async original => ({
  ...await original<object>(),
  registerPlugin: () => ({
    write: async ({ root, path, data, expected }: { root: string; path: string; data: string; expected?: string }) => {
      const at = `${root}/${path}`
      phone.beforeSwap(at)
      if (expected !== undefined && !phone.files.has(at)) throw Object.assign(new Error('GONE'), { code: 'GONE' })
      phone.files.set(at, data)
    },
  }),
}))
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Documents: 'DOCUMENTS' },
  Encoding: { UTF8: 'utf8' },
  Filesystem: {
    readFile: async ({ path }: { path: string }) => { phone.need(path); return { data: phone.files.get(path) } },
    stat: async ({ path }: { path: string }) => { phone.need(path); return { size: phone.files.get(path)!.length, mtime: 1000, ctime: 1000 } },
    mkdir: async () => {},
    readdir: async ({ path }: { path: string }) => {
      const names = new Map<string, string>()
      for (const file of phone.files.keys()) {
        if (!file.startsWith(`${path}/`)) continue
        const [name, ...below] = file.slice(path.length + 1).split('/')
        names.set(name, below.length ? 'directory' : 'file')
      }
      return { files: [...names].map(([name, type]) => ({ name, type })) }
    },
    deleteFile: async ({ path }: { path: string }) => { phone.need(path); phone.files.delete(path) },
    writeFile: async ({ path, data }: { path: string; data: string }) => { phone.files.set(path, data) },
    rename: async ({ from, to }: { from: string; to: string }) => {
      phone.beforeSwap(to)
      phone.need(from)
      phone.files.set(to, phone.files.get(from)!)
      phone.files.delete(from)
    },
  },
}))

const NOTE = 'vault/a.md'
beforeEach(() => {
  phone.files.clear()
  setVaultFSInstance(new CapacitorVaultFS('vault'))
})

it('is not made again, and the save says that the note is gone', async () => {
  phone.files.set(NOTE, 'old')
  const base = await readMarkdownDocument('a.md')
  phone.beforeSwap = (path) => { if (path === NOTE) phone.files.delete(NOTE) }
  const said = await saveMarkdownDocument({ path: 'a.md', content: 'typed', baseMtime: base.mtime, baseHash: base.hash })
    .then(() => 'saved', (error: Error) => error.message)
  expect(phone.files.has(NOTE)).toBe(false)
  expect(said).toContain('not there any more')
})
