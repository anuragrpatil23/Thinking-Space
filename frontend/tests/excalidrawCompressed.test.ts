// @vitest-environment jsdom
// Obsidian packs the scene of a drawing small, unless it is told not to. Every reader of a drawing reads that.
import { afterEach, expect, it } from 'vitest'

import { loadExcalidrawSvgPreviewBlock } from '@/services/lego_blocks/integrations/excalidrawPreviewBlock'
import { resetVaultFSInstance, setVaultFSInstance } from '@/services/lego_blocks/integrations/fsBlock'
import { extractExcalidrawHighlights } from '@/services/orchestrators/excalidrawHighlightsOrch'
import { createMemoryVaultFsBlock } from './helpers/memoryVaultFsBlock'

// The words "garden plan" with a thick, see-through stroke over them.
const PACKED = 'N4IgLgngDgpiBcIYA8DGBDANgSwCYCd0B3EAGiUxgFsYA7MAZwQG1Q8Fwzxo5EwUwXZAgAM5CKPJE8YABYIAjCLEhZMbAHNZg+ACYVAMwD29AMrYAXrwUA2cv2Q6QG9Plx0ABFEzpaIAL6kbLgc8vY8HAb4MDAExEKSIBLwKtK4corK5Gqa2gj65Axg+EYA1jAAwkaYRvgcAMQG6ABGygCsXEUl5QDqMvLwCrrkRlDoqNiQCAAsKlBG2PRM8MzMYroAuqTMSmIKABwbG/7HQA==='
const FILE = `---\nexcalidraw-plugin: parsed\n---\n\`\`\`json\n{ "not": "a drawing" }\n\`\`\`\n# Excalidraw Data\n\n%%\n## Drawing\n\`\`\`compressed-json\n${PACKED.slice(0, 256)}\n\n${PACKED.slice(256)}\n\`\`\`\n%%\n`
afterEach(resetVaultFSInstance)

it('has a small picture, and its highlights are found', async () => {
  setVaultFSInstance(createMemoryVaultFsBlock({ 'plan.excalidraw.md': FILE }).fs)
  expect(await loadExcalidrawSvgPreviewBlock('plan.excalidraw.md')).toContain('garden plan')
  expect(JSON.stringify(await extractExcalidrawHighlights('plan.excalidraw.md'))).toContain('"text":"garden')
})
