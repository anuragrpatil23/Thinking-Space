// A feed's text (RSS, Atom, RDF) read into articles nobody has touched yet. Pure.
import { parseFeed } from 'feedsmith'
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { extractFirstHtmlImageBlock, extractRssItemImageBlock } from '@/services/lego_blocks/units/rssItemImageBlock'

/** The feed's own title ('' when it has none) and its articles, in the feed's order. Throws when the text is not a feed. */
export function parseRssFeedBlock(body: string, feedId: string): { title: string; items: RssFeedItemBlock[] } {
  const { format, feed } = parseFeed(body)
  const feedAny = feed as Record<string, unknown>
  const entries = (
    format === 'atom'
      ? (feedAny.entries as Record<string, unknown>[] | undefined)
      : (feedAny.items as Record<string, unknown>[] | undefined)
  ) ?? []

  const feedTitleRaw = feedAny.title
  const title = typeof feedTitleRaw === 'string' ? feedTitleRaw.trim() : ''

  const items: RssFeedItemBlock[] = entries.map(item => {
    const guidObj = item.guid as { value?: string } | undefined
    const guid = typeof item.id === 'string' ? item.id : guidObj?.value
    const linkRaw = item.link ?? item.url
    const link = typeof linkRaw === 'string' ? linkRaw
      : (Array.isArray(item.links) ? extractAtomLinkBlock(item.links) : undefined)
    const titleRaw = item.title
    const title = typeof titleRaw === 'string' ? titleRaw
      : (typeof titleRaw === 'object' && titleRaw !== null ? String((titleRaw as { value?: unknown }).value ?? '') : '')
    // Prefer full feed content. The compact reader only showed a short
    // excerpt, but the timeline's job is to let the feed itself carry the
    // decision before someone opens the original page.
    const bodyRaw = item.content ?? item.description ?? item.summary
    const description = typeof bodyRaw === 'string' ? bodyRaw
      : (typeof bodyRaw === 'object' && bodyRaw !== null ? String((bodyRaw as { value?: unknown }).value ?? '') : '')
    // Structured media first; the body's first <img> is the fallback, and has
    // to be read before `description` is stripped to plain text below.
    const imageUrl = extractRssItemImageBlock(item, link ?? '')
      ?? extractFirstHtmlImageBlock(description, link ?? '')
    // Slashdot and other RSS 1.0/RDF feeds carry no <pubDate>; their date is
    // Dublin Core (`dc:date`), which feedsmith exposes under item.dc / dcterms.
    const pubDate = extractDateBlock(
      item.pubDate ?? item.published ?? item.updated
      ?? extractDublinCoreDateBlock(item.dc) ?? extractDublinCoreDateBlock(item.dcterms),
    )
    const id = normalizeRssFeedItemIdBlock(feedId, guid, link, title)

    return {
      id,
      feedId,
      title,
      link: link ?? '',
      description: stripHtmlBlock(description),
      pubDate,
      imageUrl,
      read: false,
      viewedAt: null,
      dismissedAt: null,
      tags: [],
      keep: false,
      important: false,
    }
  })
  return { title, items }
}

/**
 * Stable ID for an RSS item from its GUID or link hash.
 */
export function normalizeRssFeedItemIdBlock(
  feedId: string,
  guid: string | undefined,
  link: string | undefined,
  title: string | undefined,
): string {
  const raw = guid || link || title || ''
  return `${feedId}::${simpleHashBlock(raw)}`
}

function simpleHashBlock(value: string): string {
  let hash = 0
  for (let i = 0; i < value.length; i++) {
    const char = value.charCodeAt(i)
    hash = ((hash << 5) - hash) + char
    hash |= 0
  }
  return Math.abs(hash).toString(36)
}

function extractAtomLinkBlock(links: unknown[]): string | undefined {
  for (const link of links) {
    if (typeof link === 'object' && link !== null) {
      const rec = link as Record<string, unknown>
      if (typeof rec.href === 'string') return rec.href
    }
  }
  return undefined
}

function extractDateBlock(value: unknown): string | null {
  if (typeof value === 'string') return value
  if (value instanceof Date) return value.toISOString()
  return null
}

/** Pull a date out of a feedsmith Dublin Core namespace object (`dc`/`dcterms`).
 *  Dublin Core fields are repeatable, so prefer the `dates` array and fall back
 *  to the deprecated single `date`. */
function extractDublinCoreDateBlock(dc: unknown): unknown {
  if (!dc || typeof dc !== 'object') return undefined
  const obj = dc as { date?: unknown; dates?: unknown }
  if (Array.isArray(obj.dates) && obj.dates.length > 0) return obj.dates[0]
  return obj.date
}

function stripHtmlBlock(html: string): string {
  return html.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim()
}
