import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { splitFrontmatterDocumentBlock } from '@/services/lego_blocks/units/linkIndexBlock'
import { linkPreviewExcerptBlock, type LinkPreviewExcerptBlock } from '@/services/lego_blocks/units/linkPreviewExcerptBlock'

// Read a top-level scalar (e.g. `summary`) from raw frontmatter text. Handles
// quoted and unquoted values; skips YAML block scalars (`|`/`>`).
function readFrontmatterScalarBlock(frontmatter: string, key: string): string | undefined {
  const m = new RegExp(`^${key}:[ \\t]*(.+?)[ \\t]*$`, 'm').exec(frontmatter)
  if (!m) return undefined
  const raw = m[1].trim()
  if (/^[|>][-+]?$/.test(raw)) return undefined
  const unquoted = raw.replace(/^"(.*)"$/, '$1').replace(/^'(.*)'$/, '$1').trim()
  return unquoted || undefined
}

/** A note's own frontmatter `summary:`, for the graph's detail card. Null when it
 *  has none, is not markdown or cannot be read. Reads one file, on demand. */
export async function readFileSummaryOrch(path: string): Promise<string | null> {
  if (!/\.md$/i.test(path)) return null
  try {
    const { frontmatter } = splitFrontmatterDocumentBlock(await getVaultFS().read(path))
    return (frontmatter && readFrontmatterScalarBlock(frontmatter, 'summary')) || null
  } catch {
    return null
  }
}

// A link's hover card (MarkdownDocumentBlock): the linked note's title, its
// frontmatter `summary` if it has one, and its first lines. Cached briefly so
// moving back and forth over the same link reads the file once.
export interface LinkPreviewOrch extends LinkPreviewExcerptBlock {
  path: string
  summary?: string
}
const LINK_PREVIEW_TTL_MS = 30_000
const linkPreviewCache = new Map<string, { at: number; value: Promise<LinkPreviewOrch | null> }>()

export function readLinkPreviewOrch(path: string): Promise<LinkPreviewOrch | null> {
  const cached = linkPreviewCache.get(path)
  if (cached && Date.now() - cached.at < LINK_PREVIEW_TTL_MS) return cached.value
  const value = (async (): Promise<LinkPreviewOrch | null> => {
    if (!/\.md$/i.test(path)) return { path, title: path.split('/').pop() ?? path, excerpt: '' }
    try {
      const content = await getVaultFS().read(path)
      const { frontmatter, body } = splitFrontmatterDocumentBlock(content)
      const summary = frontmatter ? readFrontmatterScalarBlock(frontmatter, 'summary') : undefined
      return { path, summary, ...linkPreviewExcerptBlock(path, body) }
    } catch {
      return null
    }
  })()
  linkPreviewCache.set(path, { at: Date.now(), value })
  if (linkPreviewCache.size > 200) {
    const oldest = linkPreviewCache.keys().next().value
    if (oldest !== undefined) linkPreviewCache.delete(oldest)
  }
  return value
}
