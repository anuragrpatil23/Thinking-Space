import { afterEach, describe, expect, it } from 'vitest'
import { feedAddressBlock, registerFeedAddressBlock } from '@/services/lego_blocks/units/feedAddressBlock'

afterEach(() => registerFeedAddressBlock(null))

describe('where the Feed is', () => {
  it("is the app's own page when no tab shows it", () => {
    expect(feedAddressBlock(null)).toBe('/feed')
    expect(feedAddressBlock('feed::a&b')).toBe('/feed?rss=feed%3A%3Aa%26b')
  })

  it('is inside the tab that says it shows it', () => {
    registerFeedAddressBlock('/tab/sample?view=feed')
    expect(feedAddressBlock()).toBe('/tab/sample?view=feed')
    expect(feedAddressBlock(null, { toArticles: true })).toBe('/tab/sample?view=feed&articles=1')
    expect(feedAddressBlock('feed::a')).toBe('/tab/sample?view=feed&rss=feed%3A%3Aa')
  })
})
