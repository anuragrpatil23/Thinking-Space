// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ExcalidrawViewToolsBlock } from '@/components/lego_blocks/integrations/ExcalidrawViewToolsBlock'
import type { ExcalidrawCanvasApiBlock, ExcalidrawViewportStateBlock } from '@/services/lego_blocks/integrations/excalidrawIntegrationBlock'
import { computeMiniMapBounds } from '@/services/lego_blocks/integrations/excalidrawSceneAnalysisBlock'
import { sceneKeepsOwnViewBlock } from '@/services/lego_blocks/integrations/excalidrawViewportBlock'
import { parseExcalidrawScene } from '@/services/lego_blocks/integrations/excalidrawFileBlock'
import { buildMindmapSceneFromMarkdownBlock, serializeMindmapSceneToMarkdownBlock } from '@/services/lego_blocks/integrations/mindmapBuilderBlock'
import { getDefaultMindmapBuildOptionsOrch } from '@/services/orchestrators/mindmapBuilderOrch'
import { viewFromBeginningBlock } from '@/services/lego_blocks/units/excalidrawOpeningViewBlock'

const mindmap = (markdown: string) => {
  const { scene } = buildMindmapSceneFromMarkdownBlock(markdown, 'A note.md', getDefaultMindmapBuildOptionsOrch())
  return parseExcalidrawScene(serializeMindmapSceneToMarkdownBlock(scene))!
}
const small = mindmap('# A\n\n## B\n\nwords\n\n## C\n\nwords\n')

function canvas() {
  let view: ExcalidrawViewportStateBlock = { scrollX: 0, scrollY: 0, zoom: 1 }
  const listeners = new Set<(view: ExcalidrawViewportStateBlock) => void>()
  const move = (next: Partial<ExcalidrawViewportStateBlock>) => { view = { ...view, ...next }; listeners.forEach((tell) => tell(view)) }
  const api = {
    getViewportStateBlock: () => view,
    updateViewportBlock: move,
    onChangeBlock: () => () => undefined,
    onViewportChangeBlock: (tell: (view: ExcalidrawViewportStateBlock) => void) => { listeners.add(tell); return () => listeners.delete(tell) },
  } as unknown as ExcalidrawCanvasApiBlock
  return { api, move, view: () => view }
}

describe('a drawing opens where there is something to see', () => {
  afterEach(cleanup)

  it('a mindmap keeps no view of its own, fresh or saved; a drawing left somewhere does', () => {
    expect(sceneKeepsOwnViewBlock(small.appState)).toBe(false)
    expect(sceneKeepsOwnViewBlock({})).toBe(false)
    expect(sceneKeepsOwnViewBlock({ scrollX: 0, scrollY: -40, zoom: { value: 1 } })).toBe(true)
    expect(sceneKeepsOwnViewBlock({ scrollX: 0, scrollY: 0, zoom: { value: 0.5 } })).toBe(true)
  })

  it('fits again when the frame changes, and stays where a hand left it, also when drawn anew', () => {
    const box = document.createElement('div')
    const bounds = computeMiniMapBounds(small.elements)
    const tools = (api: ExcalidrawCanvasApiBlock, width: number) => (
      <ExcalidrawViewToolsBlock api={api} bounds={bounds} elements={small.elements} size={size(width)} container={{ current: box }} editable={false} compact={false}
        minFitZoom={0.1} keepsOwnView={false} onFit={vi.fn()} map={null} mapSize={{ w: 120, h: 80 }} />
    )
    const sizes = new Map<number, { width: number; height: number }>()
    const size = (width: number) => sizes.get(width) ?? sizes.set(width, { width, height: 400 }).get(width)!
    const one = canvas()
    const { rerender } = render(tools(one.api, 1000))
    const wide = one.view()
    expect(wide.zoom).toBeLessThan(1)
    expect((bounds!.minX + bounds!.width + wide.scrollX) * wide.zoom).toBeLessThanOrEqual(1000)
    rerender(tools(one.api, 500))
    const narrow = one.view()
    expect(narrow).not.toEqual(wide)

    fireEvent.wheel(box)
    one.move({ zoom: 0.8, scrollX: 12, scrollY: 34 })
    rerender(tools(one.api, 1000))
    expect(one.view()).toEqual({ zoom: 0.8, scrollX: 12, scrollY: 34 })

    const two = canvas()
    rerender(tools(two.api, 1000))
    expect(two.view()).toEqual({ zoom: 0.8, scrollX: 12, scrollY: 34 })
    fireEvent.wheel(box)
    two.move({ scrollX: 99 })
    expect(two.view().scrollX).toBe(99)
  })

  it("the map of a drawing that is read stands over the iPhone's dock", () => {
    const { container } = render(
      <ExcalidrawViewToolsBlock api={canvas().api} bounds={null} elements={[]} size={{ width: 390, height: 700 }} container={{ current: document.createElement('div') }} editable={false} compact
        minFitZoom={0.1} keepsOwnView={false} onFit={vi.fn()} map={<i>map</i>} mapSize={{ w: 120, h: 80 }} />,
    )
    expect(container.querySelector('i')!.parentElement!.className).toContain('[html[data-ltm-ios-phone=true]_&]:bottom-[calc(var(--ltm-safe-bottom,0px)+4.75rem)]')
  })

  it('shows the root of a tree too large for the frame, not its empty corner', () => {
    const bounds = { minX: 0, minY: 0, width: 20000, height: 9000 }
    const root = { type: 'rectangle', x: 9800, y: 0, width: 400, height: 100 }
    const at = (elements: unknown[]) => viewFromBeginningBlock({ zoom: 0.1, size: { width: 1000, height: 300 }, bounds, margin: 24, elements })
    expect(at([root, { ...root, x: 0, y: 8000 }])).toEqual({ zoom: 0.1, scrollX: -5000, scrollY: 240 })
    expect(at([root, { ...root, x: 0, y: 50 }])).toEqual({ zoom: 0.1, scrollX: 240, scrollY: 240 })
  })
})
