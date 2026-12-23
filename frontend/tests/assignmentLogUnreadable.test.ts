// The two filing logs are only ever added to: one that cannot be read is not an
// empty one. docs/contracts/ASSIGNMENT.md.

import { afterEach, expect, it } from 'vitest'

import { appendProposalsBlock, appendVerdictsBlock, readAllVerdictsBlock, readProposalsBlock } from '@/services/lego_blocks/integrations/assignmentLogStoreBlock'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

afterEach(() => { resetVaultFSInstance() })

const stores = {
  'proposals': { file: 'ai-activity/proposals/example.jsonl', add: () => appendProposalsBlock('example', [{ sessionId: 's-new', at: '2026-01-05T10:00:00Z' } as never]) },
  'verdicts': { file: 'ai-activity/assignment-log/2026-01.jsonl', add: () => appendVerdictsBlock([{ sessionId: 's-new', at: '2026-01-05T10:00:00Z' } as never]) },
}
for (const [name, { file, add }] of Object.entries(stores)) {
  it(`${name}: nothing is written over when the file cannot be reached, and the first line of a new log is`, async () => {
    const vault = createMemoryVaultFsBlock({ [file]: '{"sessionId":"s-old"}\n' })
    setVaultFSInstance(vault.fs)
    const { read, exists } = vault.fs
    // What the desktop sees when the file is there and the system refuses it.
    vault.fs.exists = async () => false
    vault.fs.read = async () => { throw new Error('EACCES: permission denied') }
    await expect(add()).rejects.toThrow('EACCES')
    expect(vault.files.get(file)).toBe('{"sessionId":"s-old"}\n')
    Object.assign(vault.fs, { read, exists })
    await add()
    expect(vault.files.get(file)).toMatch(/s-old[\s\S]*s-new/)
    vault.files.delete(file)
    await add()
    expect(vault.files.get(file)).toContain('s-new')
  })
}

it('reading them says so too, when nobody can say whether they are there', async () => {
  const vault = createMemoryVaultFsBlock({ 'ai-activity/proposals/example.jsonl': '{}\n', 'ai-activity/assignment-log/2026-01.jsonl': '{}\n' })
  setVaultFSInstance(vault.fs)
  // The phone while iCloud does not answer: `exists` says no, a folder lists as empty.
  vault.fs.exists = async () => false
  vault.fs.read = async () => { throw new Error('no answer') }
  vault.fs.list = async () => ({ files: [], folders: [] })
  vault.fs.listFileStats = async () => []
  vault.fs.isMissing = async () => { throw new Error('no answer') }
  await expect(readProposalsBlock('example')).rejects.toThrow('no answer')
  await expect(readAllVerdictsBlock()).rejects.toThrow('no answer')
})

it('a project and a vault without any log yet read as empty', async () => {
  const vault = createMemoryVaultFsBlock()
  setVaultFSInstance(vault.fs)
  vault.fs.isMissing = async path => !(await vault.fs.exists(path))
  expect((await readProposalsBlock('example')).proposals).toEqual([])
  expect((await readAllVerdictsBlock()).verdicts).toEqual([])
})
