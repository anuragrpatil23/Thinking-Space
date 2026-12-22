import { describe, expect, it } from 'vitest'
import { getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { GRAPH_NODE_BLOCK, colourChannelsBlock, rgbBlock } from '@/services/lego_blocks/units/chartPaletteBlock'

// The glow behind a project's notes in the graph. The graph is handed `rgb(…)` strings
// (getProjectColor) and read only `#rrggbb`, so every region glowed the grey of a note with no
// project (until 2026-12-22).

describe("a region's glow", () => {
  it.each([false, true])("is its project's own colour, dark: %s", (dark) => {
    for (const project of ['Projects', 'Areas', 'Journal', '<unknown>']) {
      const { stroke } = getProjectColor(project, dark)
      expect(rgbBlock(colourChannelsBlock(stroke))).toBe(stroke)
      expect(colourChannelsBlock(stroke)).not.toEqual(colourChannelsBlock(GRAPH_NODE_BLOCK))
    }
  })

  it('reads a hex and an rgba too, and falls back to the plain note', () => {
    expect(colourChannelsBlock('#c73773')).toEqual([199, 55, 115])
    expect(colourChannelsBlock('rgba(1, 2, 3, 0.5)')).toEqual([1, 2, 3])
    expect(colourChannelsBlock('teal')).toEqual(colourChannelsBlock(GRAPH_NODE_BLOCK))
  })
})
