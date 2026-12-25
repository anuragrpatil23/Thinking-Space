import { describe, expect, it, vi } from 'vitest'
import { createScienceTogetherBlock } from '@/services/lego_blocks/units/scienceTogetherBlock'
import { scienceTimeValueBlock } from '@/services/lego_blocks/units/scienceTimeReadBlock'

describe('charts read together', () => {
  it('points in all, and a chart that is left late takes nothing from the next', () => {
    const together = createScienceTogetherBlock()
    const told = vi.fn()
    const stop = together.subscribe(told)
    together.point('a', 5)
    together.point('a', 5)
    expect(told).toHaveBeenCalledTimes(1)
    together.point('b', 7)
    together.point('a', null)
    expect(together.read()).toEqual({ at: 7, by: 'b', view: null })
    together.point('b', null)
    expect(together.read().at).toBeNull()
    stop()
    together.point('a', 1)
    expect(told).toHaveBeenCalledTimes(3)
  })
  it('keeps the stretch while the pointer moves', () => {
    const together = createScienceTogetherBlock()
    together.zoom([2, 8])
    together.point('a', 5)
    expect(together.read()).toEqual({ at: 5, by: 'a', view: [2, 8] })
  })
})

describe('a line read between its points', () => {
  const line = { key: 'a', name: 'a', points: [{ at: 0, value: 1 }, { at: 10, value: 2 }, { at: 20, value: null }] }
  it('gives the nearest point, and nothing before, after or in a gap', () => {
    const near = { ...line, readsNearest: true }
    expect([-1, 0, 4, 6, 10, 16, 21].map(at => scienceTimeValueBlock(near, at))).toEqual([null, 1, 1, 2, 2, null, null])
  })
  it('reads only its points where that is not asked for', () => {
    expect(scienceTimeValueBlock(line, 4)).toBeNull()
  })
})
