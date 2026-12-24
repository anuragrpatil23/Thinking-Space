// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { useExcalidrawMapBlock } from '@/components/lego_blocks/hooks/shared/useExcalidrawMapBlock'
import { useDrawingBelowToolsBlock } from '@/components/lego_blocks/hooks/shared/useDrawingBelowToolsBlock'
import { useExcalidrawOpeningViewBlock } from '@/components/lego_blocks/hooks/shared/useExcalidrawOpeningViewBlock'
import { useExcalidrawPensBlock } from '@/components/lego_blocks/hooks/shared/useExcalidrawPensBlock'
import type { ExcalidrawCanvasApiBlock } from '@/services/lego_blocks/integrations/excalidrawIntegrationBlock'
import { analyzeScene, EMPTY_SCENE_ANALYSIS } from '@/services/lego_blocks/integrations/excalidrawSceneAnalysisBlock'

vi.mock('@/services/orchestrators/excalidrawHighlighterOrch', async (original) => ({
  ...await original<object>(), loadExcalidrawHighlighterPresetsOrch: async () => [],
}))
beforeEach(() => localStorage.clear())

const shape = (x: number) => ({ id: `s${x}`, type: 'rectangle', x, y: 100, width: 100, height: 100, version: 1 })
function canvas(elements: Array<Record<string, unknown>> = []) {
  let appState: Record<string, unknown> = { activeTool: { type: 'hand' } }
  let view = { scrollX: 0, scrollY: 0, zoom: 1 }
  return {
    getAppStateBlock: () => appState,
    updateAppStateBlock: (next: Record<string, unknown>) => { appState = { ...appState, ...next } },
    getSceneElementsBlock: () => elements,
    getViewportStateBlock: () => view,
    updateViewportBlock: vi.fn((next: typeof view) => { view = { ...view, ...next } }),
    onViewportChangeBlock: () => null,
  } as unknown as ExcalidrawCanvasApiBlock
}
const frame = () => act(() => new Promise<void>(resolve => setTimeout(resolve, 60)))

it('a picked pen draws with its own width, and stays the picked one', async () => {
  const api = canvas()
  const { result } = renderHook(() => useExcalidrawPensBlock({ api, editable: true, content: '' }))
  await frame()
  const pens = result.current.palette.presets
  for (const pen of [pens[0], pens[2]]) {
    act(() => result.current.palette.onSelectPreset(pen.id))
    act(() => result.current.onAppState(api.getAppStateBlock()))
    expect(result.current.palette.activePresetId).toBe(pen.id)
    if (pen.strokeWidth > 0) expect(api.getAppStateBlock().currentItemStrokeWidth).toBe(pen.strokeWidth)
  }
  act(() => result.current.palette.onPenDefaultsChange({ ...result.current.palette.penDefaults, strokeColor: '#ff0000' }))
  act(() => result.current.palette.onSelectPreset(pens[0].id))
  expect(api.getAppStateBlock().currentItemStrokeColor).not.toBe('#ff0000')
  act(() => result.current.palette.onSelectPreset(pens[2].id))
  expect(api.getAppStateBlock().currentItemStrokeColor).toBe('#ff0000')
})

it('the map follows a shape that Excalidraw changed in place', async () => {
  const elements = [shape(0)]
  const api = canvas(elements)
  const scene = { elements: [shape(0)], appState: {}, files: {} }
  const size = { width: 800, height: 600 }
  const { result } = renderHook(() => useExcalidrawMapBlock({ api, scene, size, editable: true, large: false, isIos: false }))
  await frame()
  Object.assign(elements[0], { width: 500, version: 2 })
  act(() => result.current.onShapes(elements))
  await act(() => new Promise<void>(resolve => setTimeout(resolve, 320)))
  expect(result.current.bounds?.width).toBe(500)
})

it('a drawing left at a view with shapes in it opens there, and one left beside them on them', async () => {
  for (const [x, moved] of [[100, false], [9000, true]] as const) {
    const elements = [shape(x)]
    const api = canvas(elements)
    const scene = { elements, appState: {}, files: {} }
    const size = { width: 800, height: 600 }
    const base = { api, scene, documentKey: 'a', size, editable: true, compact: false, isIos: false }
    const { rerender } = renderHook(props => useExcalidrawOpeningViewBlock(props), { initialProps: { ...base, analysis: EMPTY_SCENE_ANALYSIS } })
    await frame()
    expect(api.updateViewportBlock).not.toHaveBeenCalled()
    rerender({ ...base, analysis: analyzeScene(scene) })
    await frame()
    expect(vi.mocked(api.updateViewportBlock).mock.calls.length > 0).toBe(moved)
  }
})

it('on iOS a first row under the tools comes out from under them, once, and one further down stays', async () => {
  const container = document.createElement('div')
  container.innerHTML = '<div class="App-toolbar"></div>'
  Object.defineProperty(container, 'clientHeight', { value: 800 })
  container.firstElementChild!.getBoundingClientRect = () => ({ top: 60, bottom: 110, height: 50 }) as DOMRect
  for (const [y, scrollY] of [[100, 26], [300, null], [-50, null]] as const) {
    const elements = [{ ...shape(0), y }]
    const api = canvas(elements)
    const { result } = renderHook(() => useDrawingBelowToolsBlock({ api, containerRef: { current: container }, documentKey: 'a', on: true }))
    act(() => { result.current(elements); result.current(elements) })
    await frame()
    expect(vi.mocked(api.updateViewportBlock).mock.calls.map(([view]) => view.scrollY)).toEqual(scrollY === null ? [] : [scrollY])
  }
})
