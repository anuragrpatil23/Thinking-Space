import { describe, expect, it } from 'vitest'
import { dayTokensBlock } from '@/components/lego_blocks/units/aiActivityChainTextBlock'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'

const tokens = { input: 100, output: 20, cacheRead: 3000, cacheCreation: 400 }
const chain = (...sessions: object[]) => ({ sessions }) as unknown as ActivityChain

describe('what a day of sittings used together', () => {
  it('keeps fresh tokens apart from cached ones, and counts a sitting once however many sessions it has', () => {
    const totals = dayTokensBlock([
      chain({ tokens, model: 'claude-opus-4-5' }, { tokens, model: 'claude-opus-4-5' }),
      chain({ tokens: undefined }),
    ])
    expect(totals).toMatchObject({ totalFreshTokens: 240, totalCachedTokens: 6800, chainsWithTokens: 1, unpricedSessions: 0 })
    expect(totals.totalCostUsd).toBeGreaterThan(0)
  })

  it('counts a session whose model has no price, so the total can say that it is a floor', () => {
    const totals = dayTokensBlock([chain({ tokens, model: 'a-model-nobody-knows' })])
    expect(totals).toMatchObject({ totalCostUsd: 0, totalFreshTokens: 120, chainsWithTokens: 1, unpricedSessions: 1 })
  })

  it('a day without sittings used nothing', () => {
    expect(dayTokensBlock([])).toEqual({ totalCostUsd: 0, totalFreshTokens: 0, totalCachedTokens: 0, chainsWithTokens: 0, unpricedSessions: 0 })
  })
})
