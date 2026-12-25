import { beforeEach, expect, it } from 'vitest'

import { BrowserVaultFS } from '@/services/lego_blocks/integrations/browserVaultFsBlock'

// A folder as a browser gives it. What is written shows in the file once it is closed.
const files = new Map<string, string>()
const gone = () => Object.assign(new Error('not found'), { name: 'NotFoundError' })
const file = (name: string) => ({
  kind: 'file' as const,
  getFile: async () => { const text = files.get(name) ?? ''; return { size: text.length, lastModified: 0, text: async () => text } },
  createWritable: async () => {
    let next = ''
    return { write: async (data: string) => { next = data }, close: async () => { files.set(name, next) }, abort: async () => {} }
  },
})
const root = {
  getFileHandle: async (name: string, { create }: { create?: boolean } = {}) => {
    if (!files.has(name)) { if (!create) throw gone(); files.set(name, '') }
    return file(name)
  },
  getDirectoryHandle: async () => { throw gone() },
  entries: async function* () { for (const name of files.keys()) yield [name, file(name)] },
}
const fs = new BrowserVaultFS(root as unknown as FileSystemDirectoryHandle)
beforeEach(() => { files.clear(); files.set('a.md', 'old') })

// The tab was told "saved" and what another program had written in between was gone: the browser's vault did not look.
it('writes only over the text it was told to expect', async () => {
  await expect(fs.write('a.md', 'new', { expected: 'another' })).rejects.toMatchObject({ code: 'VAULT_FILE_CHANGED', isGone: false })
  expect(files.get('a.md')).toBe('old')
  await fs.write('a.md', 'new', { expected: 'old' })
  expect(files.get('a.md')).toBe('new')
})

it('makes no file again that is gone, and none over one that is there', async () => {
  await expect(fs.write('b.md', 'new', { expected: 'old' })).rejects.toMatchObject({ code: 'VAULT_FILE_CHANGED', isGone: true })
  expect(files.has('b.md')).toBe(false)
  await expect(fs.write('a.md', 'new', { expected: null })).rejects.toThrow('already exists')
  expect(files.get('a.md')).toBe('old')
  await fs.write('c.md', 'new', { expected: null })
  await fs.write('a.md', 'whatever')
  expect([files.get('c.md'), files.get('a.md')]).toEqual(['new', 'whatever'])
})
