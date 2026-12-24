import { expect, it } from 'vitest'
import { claudeSpentBlock, codexSpentBlock } from '@/services/lego_blocks/units/transcriptSpendBlock'

const tokens = (input: number, output = 0) => ({ input, output, cacheRead: 0, cacheCreation: 0 })

it('nobody measured is not the same as it cost nothing', () => {
  expect(claudeSpentBlock([], -Infinity, Infinity)).toEqual({})
  expect(codexSpentBlock([{ ts: 5, tokens: tokens(9) }], 10, 20)).toEqual({})
})

it('Claude: each response counts for its own model, and a notice that cost nothing names none', () => {
  const samples = [{ ts: 1, model: 'a', tokens: tokens(2) }, { ts: 2, model: 'b', tokens: tokens(3) }, { ts: 3, model: '<synthetic>', tokens: tokens(0) }, { ts: 4, tokens: tokens(5) }, { ts: 9, model: 'a', tokens: tokens(100) }]
  const { tokens: all, tokensByModel } = claudeSpentBlock(samples, 1, 9)
  expect(all?.input).toBe(10)
  expect(Object.entries(tokensByModel!).map(([model, { input }]) => [model, input])).toEqual([['a', 2], ['b', 3], ['(unknown model)', 5]])
})

it('Codex: a running total is taken apart, each step to the model that made it, and a restart is never negative', () => {
  const samples = [{ ts: 1, model: 'a', tokens: tokens(10) }, { ts: 5, model: 'a', tokens: tokens(14) }, { ts: 6, model: 'b', tokens: tokens(20) }, { ts: 12, model: 'b', tokens: tokens(4) }]
  expect(codexSpentBlock(samples, 5, 10)).toEqual({ tokens: tokens(10), tokensByModel: { a: tokens(4), b: tokens(6) } })
  expect(codexSpentBlock(samples, 12, 20)).toEqual({})
})
