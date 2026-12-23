import { describe, expect, it } from 'vitest'
import {
  closerPictureScaleBlock, keepPictureInRoomBlock, PICTURE_MAX_SCALE_BLOCK, pictureRealSizeBlock, startPictureViewBlock, zoomPictureBlock,
} from '@/services/lego_blocks/units/pictureZoomBlock'

const room = { width: 1000, height: 800 }
const large = { width: 2000, height: 1000 }
const small = { width: 200, height: 100 }

describe('how a picture opens', () => {
  it('is whole and in the middle, and a small one is not blown up', () => {
    expect(startPictureViewBlock(large, room, 'whole')).toEqual({ scale: 0.5, x: 0, y: 150 })
    expect(startPictureViewBlock(small, room, 'whole')).toEqual({ scale: 1, x: 400, y: 350 })
  })

  it('is as wide as the room, from its top, when it is a page', () => {
    expect(startPictureViewBlock({ width: 2000, height: 9000 }, room, 'width')).toEqual({ scale: 0.5, x: 0, y: 0 })
  })

  it('counts the screen\'s density, and gives one made of lines a size to look at', () => {
    expect(pictureRealSizeBlock({ width: 2880, height: 1800 }, 2)).toEqual({ width: 1440, height: 900 })
    expect(pictureRealSizeBlock({ width: 24, height: 12 }, 2, true)).toEqual({ width: 1200, height: 600 })
  })
})

describe('zooming and moving', () => {
  it('keeps the point under the pointer where it is', () => {
    const from = { scale: 1, x: -400, y: -100 }
    const at = { x: 700, y: 300 }
    const next = zoomPictureBlock(from, 1.7, at, large, room)
    expect((at.x - next.x) / next.scale).toBeCloseTo((at.x - from.x) / from.scale)
    expect((at.y - next.y) / next.scale).toBeCloseTo((at.y - from.y) / from.scale)
  })

  it('goes no further out than whole, and no further in than its most', () => {
    expect(zoomPictureBlock({ scale: 1, x: 0, y: 0 }, 0.01, { x: 0, y: 0 }, large, room)).toEqual(startPictureViewBlock(large, room, 'whole'))
    expect(zoomPictureBlock({ scale: 1, x: 0, y: 0 }, 99, { x: 0, y: 0 }, large, room).scale).toBe(PICTURE_MAX_SCALE_BLOCK)
  })

  it('cannot be moved out of sight', () => {
    expect(keepPictureInRoomBlock({ scale: 1, x: 5000, y: 5000 }, large, room)).toEqual({ scale: 1, x: 0, y: 0 })
    expect(keepPictureInRoomBlock({ scale: 1, x: -5000, y: -5000 }, large, room)).toEqual({ scale: 1, x: -1000, y: -200 })
  })

  it('has somewhere to go on a double-click, also for a picture that is at its real size', () => {
    expect(closerPictureScaleBlock(0.5)).toBe(1)
    expect(closerPictureScaleBlock(1)).toBe(2)
  })
})
