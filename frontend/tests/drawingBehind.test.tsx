// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { useRef } from 'react'
import { expect, it } from 'vitest'
import { useDrawingBehindBlock } from '@/components/lego_blocks/hooks/shared/useDrawingBehindBlock'
import RouteActivityProviderBlock from '@/components/lego_blocks/units/RouteActivityProviderBlock'
import type { ExcalidrawCanvasApiBlock } from '@/services/lego_blocks/integrations/excalidrawIntegrationBlock'

// Each drawing in a tab behind held 28 MB of graphics memory for the empty canvas its handles are drawn on.

let state: Record<string, unknown> = {}
const api = { getAppStateBlock: () => state } as unknown as ExcalidrawCanvasApiBlock
function Drawing() {
  const containerRef = useRef<HTMLDivElement>(null)
  useDrawingBehindBlock({ api, containerRef })
  return <div ref={containerRef}><canvas className="static" width={900} height={700} /><canvas className="interactive" width={900} height={700} /></div>
}
const tab = (active: boolean) => <RouteActivityProviderBlock active={active}><Drawing /></RouteActivityProviderBlock>
const sizes = (box: HTMLElement) => [...box.querySelectorAll('canvas')].map(each => `${each.width}x${each.height}`)

it('behind another tab it keeps the drawing and lets the empty canvas over it go', () => {
  state = { selectedElementIds: {}, searchMatches: [] }
  const { container, rerender } = render(tab(true))
  rerender(tab(false))
  expect(sizes(container)).toEqual(['900x700', '0x0'])
  rerender(tab(true))
  expect(sizes(container)).toEqual(['900x700', '900x700'])
})

it('keeps a canvas with handles on it, and the size a larger window gave it meanwhile', () => {
  state = { selectedElementIds: { a: true } }
  const { container, rerender } = render(tab(true))
  rerender(tab(false))
  expect(sizes(container)).toEqual(['900x700', '900x700'])
  rerender(tab(true))
  state = {}
  rerender(tab(false))
  Object.assign(container.querySelector('canvas.interactive')!, { width: 1200, height: 800 })
  rerender(tab(true))
  expect(sizes(container)[1]).toBe('1200x800')
})
