import { expect, it } from 'vitest'
import { projectPrefixOfBlock } from '@/services/lego_blocks/integrations/vaultGraphBlock'
import { graphFolderLabelBlock } from '@/services/lego_blocks/units/projectRegistryBlock'

it('the graph says where a note lies in plain words, also one that lies in no folder', () => {
  expect(graphFolderLabelBlock(projectPrefixOfBlock('Shopping.md', []))).toBe('Not in a folder')
  expect(graphFolderLabelBlock(projectPrefixOfBlock('Travel/Lisbon.md', []))).toBe('Travel')
})
