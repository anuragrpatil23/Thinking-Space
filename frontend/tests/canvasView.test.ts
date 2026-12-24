import { expect, it } from 'vitest'

import { isOutsideBlock, toolbarPlaceBlock, visibleWorldBlock, worldPointBlock } from '@/components/lego_blocks/units/canvasViewBlock'

// The world at double size, its corner 100 right and 50 down from the canvas's.
const view = { x: 100, y: 50, scale: 2 }

it('a point on the screen is a point of the world', () => {
  expect(worldPointBlock(view, 100, 50)).toEqual({ x: 0, y: 0 })
  expect(worldPointBlock(view, 300, 250)).toEqual({ x: 100, y: 100 })
})

it('a tile is outside only when none of it is within the screen and its margin', () => {
  const seen = visibleWorldBlock(view, 800, 600, 10)
  expect(seen).toEqual({ x: -60, y: -35, w: 420, h: 320 })
  expect(isOutsideBlock({ x: -100, y: 0, w: 40, h: 40 }, seen)).toBe(false)
  expect(isOutsideBlock({ x: -101, y: 0, w: 40, h: 40 }, seen)).toBe(true)
  expect(isOutsideBlock({ x: 0, y: 286, w: 40, h: 40 }, seen)).toBe(true)
})

it('the toolbar stands over the middle of its tile, and stays on the canvas', () => {
  expect(toolbarPlaceBlock(view, { x: 100, y: 100, w: 50, h: 50 })).toEqual({ x: 350, y: 202 })
  expect(toolbarPlaceBlock(view, { x: 100, y: -100, w: 50, h: 50 }).y).toBe(8)
})
