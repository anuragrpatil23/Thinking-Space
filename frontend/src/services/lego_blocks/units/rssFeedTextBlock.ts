/** Below this much plain text, a feed item is a teaser, not the article. */
export const RSS_READABLE_MIN_CHARS_BLOCK = 1200

/** The feed itself carries enough of the story to read it. */
export function rssItemHasFeedTextBlock(item: { description: string }): boolean {
  const text = item.description.replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim()
  return text.length >= RSS_READABLE_MIN_CHARS_BLOCK
}
