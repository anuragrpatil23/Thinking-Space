import { afterEach, expect, it, vi } from 'vitest'

// What Home's AI activity card asks for once per sitting, all in one moment at the start.

const read = vi.fn(async (_path: string): Promise<string> => { throw new Error("ENOENT: no such file or directory") })
const others = vi.fn(async () => false)
vi.mock('@/services/lego_blocks/integrations/fsBlock', async (original) => ({ ...await original<object>(), getVaultFS: () => ({ read, exists: others, stat: others, list: others }) }))

afterEach(() => { vi.unstubAllGlobals() })

it('a sitting without a digest costs one request', async () => {
  const { getProjectSessionDigestBlock } = await import('@/services/lego_blocks/integrations/aiActivitySessionDigestStoreBlock')
  expect(await getProjectSessionDigestBlock('garden', 's-1')).toBeNull()
  expect(read).toHaveBeenCalledTimes(1)
  expect(others).not.toHaveBeenCalled()
})

it('whether Claude Code is there is asked once, however many wait for it, and again after a failure', async () => {
  const claudeCliProbe = vi.fn(async () => ({ available: true, version: '1' }))
  vi.stubGlobal('window', { electronAPI: { claudeCliProbe } })
  const { ClaudeCliProviderBlock } = await import('@/services/lego_blocks/integrations/intelligence/providers/claudeCliProviderBlock')
  const provider = new ClaudeCliProviderBlock()
  claudeCliProbe.mockRejectedValueOnce(new Error('busy'))
  await expect(provider.availability()).rejects.toThrow('busy')
  const answers = await Promise.all(Array.from({ length: 20 }, () => provider.availability()))
  expect(answers.every(({ available }) => available)).toBe(true)
  expect(claudeCliProbe).toHaveBeenCalledTimes(2)
  await provider.availability(true) // asked by a person
  expect(claudeCliProbe).toHaveBeenCalledTimes(3)
})
