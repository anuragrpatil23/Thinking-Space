// A folder or table that cannot be read just now is not one that is missing: the agent would make it again.
import { beforeEach, expect, it, vi } from 'vitest'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'
import { setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { validateSkillOrch } from '@/services/orchestrators/skillOrch'

vi.mock('@/services/lego_blocks/units/skillCatalogBlock', () => ({
  listSkillsBlock: () => [],
  getSkillBlock: () => ({ instructions: '', files: {}, contract: { name: 'demo', title: 'Demo', summary: '', version: 1, folder: 'demo', rules: [
    { kind: 'csv', label: 'values', file: 'data/values.csv', columns: ['month'], types: { month: 'month' }, minRows: 1 },
  ] } }),
}))

let away: string | null
beforeEach(() => {
  away = null
  const vault = createMemoryVaultFsBlock({ 'demo/data/values.csv': 'month\n2026-01\n' })
  const { read, list } = vault.fs
  const reach = (path: string) => { if (path === away) throw new Error('Operation timed out') }
  vault.fs.read = async (path) => { reach(path); return read(path) }
  vault.fs.list = async (path) => { reach(path); return list(path) }
  setVaultFSInstance(vault.fs)
})

it('a check says what could not be read, not that it is missing', async () => {
  expect((await validateSkillOrch('demo')).ok).toBe(true)
  for (away of ['demo', 'demo/data', 'demo/data/values.csv']) await expect(validateSkillOrch('demo')).rejects.toThrow('timed out')
})

it('a folder that is not there is one without files', async () => {
  expect((await validateSkillOrch('demo', 'elsewhere')).checks[0]).toMatchObject({ ok: false, detail: 'Missing' })
})
