// @vitest-environment jsdom
import { createDiskVaultBlock, resetVaultCacheBlock } from './helpers/syncVaultBlock'
import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { useVaultFolderPathsBlock } from '@/components/lego_blocks/hooks/useVaultFolderPathsBlock'
import { deleteDb } from '@/services/lego_blocks/integrations/dbBlock'
import { smartSync } from '@/services/orchestrators/vaultSyncOrch'

beforeEach(resetVaultCacheBlock)
afterEach(deleteDb)

it('offers a folder whose notes have no uuid or no properties', async () => {
  await smartSync(createDiskVaultBlock({ 'plain/a/one.md': 'No properties', 'bare/two.md': '---\ntitle: Two\n---\n', 'bare/three.md': '---\ntitle: Three\n---\n' }).fs)
  const { result } = renderHook(() => useVaultFolderPathsBlock(true))
  await waitFor(() => expect(result.current.folders).toEqual(['bare', 'plain', 'plain/a']))
})
