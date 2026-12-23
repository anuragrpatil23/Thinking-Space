import { expect, it, vi } from 'vitest'
import { readVaultFileNativeBlock } from '@/services/lego_blocks/integrations/vaultWalkPluginBlock'

const read = vi.fn()
vi.mock('@capacitor/core', async original => ({ ...await original<object>(), registerPlugin: () => ({ read }) }))

it('asks once for a file that has not come yet, and again after it has', async () => {
  let come = (_: { data: string }) => {}
  read.mockImplementationOnce(() => new Promise(resolve => { come = resolve }))
  const both = [readVaultFileNativeBlock('/v', 'a.md'), readVaultFileNativeBlock('/v', 'a.md')]
  await vi.waitFor(() => expect(read).toHaveBeenCalled())
  await Promise.resolve()
  come({ data: 'one' })
  expect(await Promise.all(both)).toEqual(['one', 'one'])
  expect(read).toHaveBeenCalledTimes(1)
  read.mockResolvedValueOnce({ data: 'two' })
  expect(await readVaultFileNativeBlock('/v', 'a.md')).toBe('two')
  read.mockRejectedValueOnce(new Error('gone'))
  await expect(readVaultFileNativeBlock('/v', 'a.md')).rejects.toThrow('gone')
  read.mockRejectedValueOnce({ code: 'UNIMPLEMENTED' })
  expect(await readVaultFileNativeBlock('/v', 'a.md')).toBeNull()
})
