import { expect, it } from 'vitest'
import { analyzeScene } from '@/services/lego_blocks/integrations/excalidrawSceneAnalysisBlock'
import { viewOnDrawingBlock, viewShowsDrawingBlock } from '@/services/lego_blocks/units/excalidrawOpeningViewBlock'

const size = { width: 1000, height: 800 }
const shape = (x: number, y: number, type = 'rectangle') => ({ id: `${type}${x}`, type, x, y, width: 100, height: 100 })
function shows(elements: object[], view: { scrollX: number; scrollY: number; zoom: number }, elementCount = elements.length) {
  const { sceneBounds, drawableCenters } = analyzeScene({ elements, appState: {}, files: {} })
  return viewShowsDrawingBlock({ view, size, bounds: sceneBounds!, centers: drawableCenters, elementCount })
}

it('leaves a drawing where it was left when shapes are in view', () => {
  expect(shows([shape(200, 200)], { scrollX: 0, scrollY: 0, zoom: 1 })).toBe(true)
})

it('does not leave it off its shapes, at a useless zoom, or on handwriting alone', () => {
  expect(shows([shape(5000, 200)], { scrollX: 0, scrollY: 0, zoom: 1 })).toBe(false)
  expect(shows([shape(200, 200)], { scrollX: 0, scrollY: 0, zoom: 0.01 })).toBe(false)
  expect(shows([shape(200, 200, 'freedraw'), shape(5000, 200)], { scrollX: 0, scrollY: 0, zoom: 1 })).toBe(false)
  expect(shows([shape(200, 200, 'freedraw')], { scrollX: 0, scrollY: 0, zoom: 1 })).toBe(true)
})

it('asks for more than one shape in view of a very large drawing', () => {
  expect(shows([shape(200, 200)], { scrollX: 0, scrollY: 0, zoom: 1 }, 1000)).toBe(false)
})

it('puts the middle of the shapes in the middle of the window, at a zoom that can be read', () => {
  const { sceneBounds } = analyzeScene({ elements: [shape(950, 1950)], appState: {}, files: {} })
  expect(viewOnDrawingBlock({ zoom: 2, size, bounds: sceneBounds! })).toEqual({ zoom: 2, scrollX: -750, scrollY: -1800 })
  expect(viewOnDrawingBlock({ zoom: 9, size, bounds: sceneBounds! }).zoom).toBe(2)
})
