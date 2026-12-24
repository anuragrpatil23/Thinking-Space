import { expect, it } from 'vitest'
import { fewAtOnceBlock } from '@/services/lego_blocks/units/fewAtOnceBlock'

it('runs everything, never more than the limit at once, also past one that fails', async () => {
  const inTurn = fewAtOnceBlock(3)
  let now = 0
  let most = 0
  const done = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => inTurn(async () => {
    most = Math.max(most, ++now)
    await Promise.resolve()
    now--
    if (i % 5 === 0) throw new Error('unreadable')
    return i
  })))
  expect(most).toBe(3)
  expect(done.filter(each => each.status === 'fulfilled')).toHaveLength(16)
  expect(await inTurn(async () => 'free again')).toBe('free again')
})
