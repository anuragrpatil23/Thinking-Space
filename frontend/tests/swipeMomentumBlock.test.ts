// Fingers on the trackpad, or the momentum after them.
import { expect, it } from 'vitest'
import { createSwipeMomentumBlock } from '@/components/lego_blocks/units/swipeMomentumBlock'

it('takes three shrinking deltas in a row for lifted fingers, and only while the page is stretched', () => {
  const pull = createSwipeMomentumBlock()
  expect([40, 36, 32, 28].map((size) => pull.hasLifted(size, true))).toEqual([false, false, false, true])
  const still = createSwipeMomentumBlock()
  expect([40, 36, 32, 28, 1].map((size) => still.hasLifted(size, false))).toEqual([false, false, false, false, false])
})

it('starts counting again when a delta grows', () => {
  const pull = createSwipeMomentumBlock()
  expect([40, 36, 32, 44, 40, 36].map((size) => pull.hasLifted(size, true))).toEqual([false, false, false, false, false, false])
})

it('swallows the tail after a release until a delta grows', () => {
  const pull = createSwipeMomentumBlock()
  pull.hasLifted(50, true)
  pull.released(1000)
  expect(pull.isTail(45, 1010)).toBe(true)
  expect(pull.isTail(40, 1020)).toBe(true)
  expect(pull.isTail(60, 1030)).toBe(false)
  expect(pull.isTail(30, 1040)).toBe(false)
})
