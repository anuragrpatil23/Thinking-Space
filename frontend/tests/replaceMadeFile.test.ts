import { expect, it, vi } from 'vitest'

import { replaceMadeFileBlock } from '@/services/lego_blocks/integrations/replaceMadeFileBlock'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

const held = vi.hoisted(() => ({ vault: null as unknown }))
vi.mock('@/services/lego_blocks/integrations/fsBlock', async (original) => ({ ...await original<object>(), getVaultFS: () => held.vault }))

it('keeps what was drawn in the file that is made again', async () => {
  const { fs, files } = createMemoryVaultFsBlock({ 'map.md': 'made, and drawn in' })
  held.vault = fs
  fs.stat = async () => ({ size: 1, mtime: 1 })
  await replaceMadeFileBlock(fs, 'map.md', 'made anew')
  expect(files.get('map.md')).toBe('made anew')
  expect([...files].some(([path, text]) => path.startsWith('.thinking-space/revisions/') && text === 'made, and drawn in')).toBe(true)
})
