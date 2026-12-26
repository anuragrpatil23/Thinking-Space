let host: string | null = null

/** A tab that shows the Feed inside itself says where (`feedAddress` in its tab.tsx); links to the Feed then open it there. */
export function registerFeedAddressBlock(address: string | null): void {
  host = address
}

/**
 * Where the Feed is, and one article in it: the app's own page `/feed`, unless a tab shows the Feed itself.
 * `toArticles`: at the list of articles, for a Feed that has other views and opens on one of them (`articles=1`).
 */
export function feedAddressBlock(itemId?: string | null, { toArticles = false } = {}): string {
  const [path, query = ''] = (host ?? '/feed').split('?')
  const params = new URLSearchParams(query)
  if (itemId) params.set('rss', itemId)
  if (toArticles) params.set('articles', '1')
  const text = params.toString()
  return text ? `${path}?${text}` : path
}
