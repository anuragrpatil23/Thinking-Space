import { siteOfUrlBlock } from '@/services/lego_blocks/units/siteCheckMemoryBlock'

/** Below this much plain text, a feed item is a teaser, not the article. */
export const RSS_READABLE_MIN_CHARS_BLOCK = 1200

/** Sites whose feed carries every story whole, however short it is (Slashdot's stories are a few paragraphs; looked at 2026-12-22). */
const WHOLE_STORY_SITES: ReadonlySet<string> = new Set(['slashdot.org'])

/** The feed itself carries enough of the story to read it. */
export function rssItemHasFeedTextBlock(item: { description: string; link?: string }): boolean {
  const text = item.description.replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim()
  if (text.length >= RSS_READABLE_MIN_CHARS_BLOCK) return true
  return text.length > 0 && WHOLE_STORY_SITES.has(siteOfUrlBlock(item.link ?? '') ?? '')
}

/** A feed item's text as paragraphs, without the feed's own "Read more of this story at …" at the end. */
export function rssTextParagraphsBlock(description: string): string[] {
  const text = description.trimEnd().replace(/\s*Read more of this story at [^\n.]{1,40}\.?$/i, '')
  return text.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean)
}
