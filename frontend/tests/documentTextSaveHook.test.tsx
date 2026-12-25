// @vitest-environment jsdom
// The saving hook when it is given another note while a save runs. docs/contracts/DURABILITY.md.

import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { useDocumentTextSaveBlock } from '@/components/lego_blocks/hooks/shared/useDocumentTextSaveBlock'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

afterEach(() => { cleanup(); resetVaultFSInstance() })

it('a save that comes back late is not put over the next note', async () => {
  const vault = createMemoryVaultFsBlock({ 'a.md': 'a', 'b.md': 'b' })
  setVaultFSInstance(vault.fs)
  const inFile: Record<string, string> = { 'a.md': 'a', 'b.md': 'b' }
  const saved = vi.fn((text: string) => { inFile['b.md'] = text })
  const note = (path: string, draft: string, content: string) => ({ path, editing: true, draft, typedRef: { current: draft }, content, known: () => ({ content: inFile[path], baseMtime: 1000, baseHash: null }) })
  const { result, rerender } = renderHook(state => useDocumentTextSaveBlock(state, { start: () => {}, saved, failed: () => {} }), { initialProps: note('a.md', 'a typed', 'a') })
  const write = vault.fs.write
  let release = () => {}
  vault.fs.write = async (path, data) => {
    if (path === 'a.md') await new Promise<void>(resolve => { release = resolve })
    await write.call(vault.fs, path, data)
  }
  const first = result.current.saveAll()
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)) })
  rerender(note('b.md', 'b typed', 'b'))
  release()
  await act(async () => { await first })
  expect(vault.files.get('a.md')).toBe('a typed')
  expect(saved.mock.calls.map(call => call[0])).not.toContain('a typed')
  await act(async () => { await result.current.saveAll() })
  expect(vault.files.get('b.md')).toBe('b typed')
})
