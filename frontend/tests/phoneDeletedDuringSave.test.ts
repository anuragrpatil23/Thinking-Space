// @vitest-environment jsdom
// The iPhone: a note deleted on the Mac in the moment before a save puts its text there is not made again.
// docs/contracts/DURABILITY.md.

import { beforeEach, expect, it, vi } from 'vitest'

import { CapacitorVaultFS } from '@/services/lego_blocks/integrations/capacitorVaultFsBlock'
import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { readMarkdownDocument, saveMarkdownDocument } from '@/services/orchestrators/markdownDocumentsOrch'

const phone = vi.hoisted(() => ({ files: new Map<string, string>(), beforeSwap: (_path: string) => {} }))
vi.mock('@capacitor/core', async original => {
  const looks = (await import('./helpers/madeUpPhoneBlock')).madeUpLooksBlock(() => phone.files)
  return {
  ...await original<object>(),
  registerPlugin: () => ({
    ...looks,
    read: async ({ root, path }: { root: string; path: string }) => ({ data: phone.files.get(`${root}/${path}`)! }),
    write: async ({ root, path, data, expected }: { root: string; path: string; data: string; expected?: string }) => {
      const at = `${root}/${path}`
      phone.beforeSwap(at)
      if (expected !== undefined && !phone.files.has(at)) throw Object.assign(new Error('GONE'), { code: 'GONE' })
      phone.files.set(at, data)
    },
  }),
  }
})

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
