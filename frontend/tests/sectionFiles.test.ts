import { beforeEach, expect, it, vi } from 'vitest'
import { deleteSectionBlock, listSectionRecordsBlock, writeSectionBlock } from '@/services/lego_blocks/integrations/aiActivityUndertakingStoreBlock'

// A section's file need not be named by its key: the imported ones are `section-<name>.md`.
const files = new Map<string, string>()
const fs = {
  read: async (path: string) => { const text = files.get(path); if (text === undefined) throw new Error(`No such file: ${path}`); return text },
  write: async (path: string, text: string) => { files.set(path, text) },
  delete: async (path: string) => { files.delete(path) },
  exists: async (path: string) => files.has(path),
  stat: async (path: string) => { if (!files.has(path)) throw new Error(`No such file: ${path}`); return { mtime: 1, ctime: 0, size: files.get(path)!.length } },
  mkdir: async () => undefined,
  list: async (dir: string) => ({ files: [...files.keys()].filter(path => path.startsWith(`${dir}/`)).map(path => path.slice(dir.length + 1)), folders: [] }),
}
vi.mock('@/services/lego_blocks/integrations/fsBlock', async original => ({ ...await original<object>(), getVaultFS: () => fs }))

const DIR = 'ai-activity/thinking-organizer/P/sections'
const section = (key: string, title: string) => `---\nuuid: u-${key}\nkey: ${key}\ntitle: "${title}"\nrecord_kind: section\nproject_id: p\nsort_order: 1\n---\n\nWords.\n`
const titles = async () => (await listSectionRecordsBlock('P')).map(({ title }) => title)

beforeEach(() => { files.clear(); files.set(`${DIR}/section-tools.md`, section('p-sec-tools', 'Tools')) })

it('a new name goes into the file the section is in, not into a second one', async () => {
  const [record] = await listSectionRecordsBlock('P')
  await writeSectionBlock('P', { ...record, title: 'Hand tools' })
  expect([...files.keys()]).toEqual([`${DIR}/section-tools.md`])
  expect(await titles()).toEqual(['Hand tools'])
})

it('a section that is already in two files is there once, as it was changed last, and goes from both', async () => {
  files.set(`${DIR}/p-sec-tools.md`, section('p-sec-tools', 'Hand tools'))
  files.set(`${DIR}/section-wood.md`, section('p-sec-wood', 'Wood'))
  expect(await titles()).toEqual(['Hand tools', 'Wood'])
  expect((await listSectionRecordsBlock('P'))[0]).toBe((await listSectionRecordsBlock('P'))[0])
  await deleteSectionBlock('P', 'p-sec-tools')
  expect(await titles()).toEqual(['Wood'])
})
