import { describe, expect, it } from 'vitest'
import { feedAddressBlock } from '@/services/lego_blocks/units/feedAddressBlock'

describe('where the Feed is', () => {
  it("is the app's own page in everyone's build, never the owner's tab", () => {
    expect(feedAddressBlock(null, false)).toBe('/feed')
    expect(feedAddressBlock('feed::a&b', false)).toBe('/feed?rss=feed%3A%3Aa%26b')
  })

  it("is inside F9 in the owner's build", () => {
    expect(feedAddressBlock(null, true)).toBe('/webull?subtab=feed&show=page')
    expect(feedAddressBlock('feed::a', true)).toBe('/webull?subtab=feed&show=page&rss=feed%3A%3Aa')
  })
})
