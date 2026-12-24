// The lead image of an article, out of the several ways a feed can carry one. Pure.


/** Image extensions we will trust from a feed enclosure. Feeds also attach
 *  audio and video (podcasts), and those must not end up in an `<img>`. */
const IMAGE_EXTENSION_RE_BLOCK = /\.(?:jpe?g|png|gif|webp|avif)(?:[?#]|$)/i

function isLikelyImageUrlBlock(url: string, mimeType?: string): boolean {
  if (mimeType) return mimeType.startsWith('image/')
  return IMAGE_EXTENSION_RE_BLOCK.test(url)
}

/** Resolve a feed-relative image against the article link, and drop anything
 *  that isn't http(s) — `data:` and protocol-relative URLs from arbitrary
 *  publishers have no business being loaded by the renderer. */
function absoluteImageUrlBlock(candidate: string, articleLink: string): string | null {
  const trimmed = candidate.trim()
  if (!trimmed) return null
  try {
    const resolved = articleLink ? new URL(trimmed, articleLink) : new URL(trimmed)
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return null
    return resolved.toString()
  } catch {
    return null
  }
}

/**
 * Pull a lead image out of a parsed feed entry.
 *
 * Feeds express this four incompatible ways, so all four are tried in order of
 * how much the publisher meant it: an explicit Media RSS thumbnail, a Media RSS
 * content object, an enclosure (shared with podcast audio, hence the type
 * check), and finally the first `<img>` in the HTML body. Returns null rather
 * than guessing — a wrong image is worse than none.
 */
export function extractRssItemImageBlock(entry: Record<string, unknown>, articleLink: string): string | null {
  const media = entry.media as Record<string, unknown> | undefined

  const fromMediaList = (value: unknown): string | null => {
    const list = Array.isArray(value) ? value : value ? [value] : []
    for (const candidate of list) {
      if (!candidate || typeof candidate !== 'object') continue
      const rec = candidate as Record<string, unknown>
      const url = typeof rec.url === 'string' ? rec.url : null
      if (!url) continue
      const type = typeof rec.type === 'string' ? rec.type : undefined
      const medium = typeof rec.medium === 'string' ? rec.medium : undefined
      if (medium && medium !== 'image') continue
      if (!isLikelyImageUrlBlock(url, type) && medium !== 'image') continue
      const resolved = absoluteImageUrlBlock(url, articleLink)
      if (resolved) return resolved
    }
    return null
  }

  const fromThumbnails = fromMediaList(media?.thumbnails ?? media?.thumbnail)
  if (fromThumbnails) return fromThumbnails

  const fromContents = fromMediaList(media?.contents ?? media?.content)
  if (fromContents) return fromContents

  const enclosures = Array.isArray(entry.enclosures)
    ? entry.enclosures
    : entry.enclosure ? [entry.enclosure] : []
  for (const enclosure of enclosures) {
    if (!enclosure || typeof enclosure !== 'object') continue
    const rec = enclosure as Record<string, unknown>
    const url = typeof rec.url === 'string' ? rec.url : null
    if (!url) continue
    const type = typeof rec.type === 'string' ? rec.type : undefined
    if (!isLikelyImageUrlBlock(url, type)) continue
    const resolved = absoluteImageUrlBlock(url, articleLink)
    if (resolved) return resolved
  }

  return null
}

/** Last resort: the first `<img src>` in an article's HTML body. Runs on the
 *  raw content before it is stripped to plain text. */
export function extractFirstHtmlImageBlock(html: string, articleLink: string): string | null {
  const match = /<img\b[^>]*?\ssrc\s*=\s*["']([^"']+)["']/i.exec(html)
  if (!match) return null
  return absoluteImageUrlBlock(match[1], articleLink)
}
