// One article as a file in the vault: its state in the header, its text under it. Read and written here only,
// so every writer keeps the header fields it does not know. Pure.
import * as yaml from 'js-yaml'
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'

/** Stable filename for an article derived from its item ID. */
export function rssItemFilenameBlock(itemId: string): string {
  // itemId format: "feed-xxx::hash" — use the hash portion as filename
  const hash = itemId.split('::')[1] ?? itemId.replace(/[^a-z0-9]/gi, '').slice(0, 16)
  return `${hash}.md`
}

interface RssItemFrontmatter {
  id: string
  feedId: string
  feedTitle: string
  title: string
  link: string
  pubDate: string | null
  imageUrl?: string | null
  fetchedAt: string
  read: boolean
  viewedAt?: string | null
  dismissedAt?: string | null
  tags?: string[]
  [key: string]: unknown
}

/** Where the header ends, or -1 when it does not. */
const headerEnd = (content: string) => content.indexOf('\n---', 4)
const bodyOf = (content: string) => content.slice(headerEnd(content) + 4).replace(/^\n+/, '')

function joinRssItemFile(header: Record<string, unknown>, body: string): string {
  const text = (yaml.dump(header, { lineWidth: -1, noRefs: true, sortKeys: false, quotingType: '"' }) as string).trimEnd()
  return `---\n${text}\n---\n\n${body}`
}

/** The header of an article's file, or null when it has none that can be read. */
export function readRssItemHeaderBlock(content: string): Record<string, unknown> | null {
  if (!content.startsWith('---')) return null
  const end = headerEnd(content)
  if (end === -1) return null
  try {
    const parsed = yaml.load(content.slice(4, end))
    return typeof parsed === 'object' && parsed !== null ? parsed as Record<string, unknown> : null
  } catch {
    return null
  }
}

export function serializeRssItemFileBlock(
  item: RssFeedItemBlock,
  feedTitle: string,
  fetchedAt: string,
): string {
  const fm: RssItemFrontmatter = {
    id: item.id,
    feedId: item.feedId,
    feedTitle,
    title: item.title,
    link: item.link,
    pubDate: item.pubDate ?? null,
    imageUrl: item.imageUrl ?? null,
    fetchedAt,
    read: item.read,
    viewedAt: item.viewedAt,
    dismissedAt: item.dismissedAt,
    tags: item.tags ?? [],
    keep: item.keep ?? false,
    important: item.important ?? false,
    // Only written when set, so ordinary article files keep their usual shape.
    ...(item.textInCache ? { textInCache: true } : {}),
    ...(item.sourceSummary ? { sourceSummary: item.sourceSummary } : {}),
    ...(item.aiSummary ? {
      aiSummary: item.aiSummary.text,
      aiSummaryModel: item.aiSummary.model,
      aiSummaryVersion: item.aiSummary.version,
      aiSummaryAt: item.aiSummary.at,
      ...(item.aiSummary.storyKey ? { aiStoryKey: item.aiSummary.storyKey } : {}),
    } : {}),
  }
  return joinRssItemFile(fm, item.description)
}

export function parseRssItemFileBlock(content: string): RssFeedItemBlock | null {
  const f = readRssItemHeaderBlock(content)
  if (!f) return null
  const id = typeof f.id === 'string' ? f.id : ''
  if (!id) return null
  const viewedAt = typeof f.viewedAt === 'string' ? f.viewedAt : null
  const dismissedAt = typeof f.dismissedAt === 'string' ? f.dismissedAt : null
  return {
    id,
    feedId: typeof f.feedId === 'string' ? f.feedId : '',
    title: typeof f.title === 'string' ? f.title : '',
    link: typeof f.link === 'string' ? f.link : '',
    description: bodyOf(content),
    pubDate: typeof f.pubDate === 'string' ? f.pubDate : null,
    imageUrl: typeof f.imageUrl === 'string' ? f.imageUrl : null,
    // Legacy `read: true` meant that the reader had engaged with an item. Keep
    // that history as a viewed event instead of silently resurrecting it as new.
    read: f.read === true || viewedAt !== null || dismissedAt !== null,
    viewedAt: viewedAt ?? (f.read === true ? (typeof f.fetchedAt === 'string' ? f.fetchedAt : new Date(0).toISOString()) : null),
    dismissedAt,
    tags: Array.isArray(f.tags) ? (f.tags as unknown[]).filter((t): t is string => typeof t === 'string') : [],
    keep: f.keep === true,
    important: f.important === true,
    // An outside tool put the full article text in the body.
    ...(f.textInCache === true ? { textInCache: true } : {}),
    ...(typeof f.sourceSummary === 'string' && f.sourceSummary.trim() ? { sourceSummary: f.sourceSummary } : {}),
    ...(typeof f.aiSummary === 'string' && f.aiSummary.trim() ? {
      aiSummary: {
        text: f.aiSummary,
        model: typeof f.aiSummaryModel === 'string' ? f.aiSummaryModel : '',
        version: typeof f.aiSummaryVersion === 'number' ? f.aiSummaryVersion : 0,
        at: typeof f.aiSummaryAt === 'string' ? f.aiSummaryAt : '',
        ...(typeof f.aiStoryKey === 'string' && f.aiStoryKey.trim() ? { storyKey: f.aiStoryKey } : {}),
      },
    } : {}),
  }
}

/** The file with some header fields changed and everything else kept, or what is wrong with it. */
export function patchRssItemFileBlock(content: string, patch: Record<string, unknown>): { content: string } | { problem: 'no-header' | 'unreadable'; error?: unknown } {
  const end = headerEnd(content)
  if (end === -1) return { problem: 'no-header' }
  let header: unknown
  try {
    header = yaml.load(content.slice(4, end))
  } catch (error) {
    return { problem: 'unreadable', error }
  }
  if (!header || typeof header !== 'object') return { problem: 'unreadable' }
  return { content: joinRssItemFile({ ...(header as Record<string, unknown>), ...patch }, bodyOf(content)) }
}

/** The file with its text replaced by the whole article's, or null when its header cannot be read. */
export function fillRssItemFileBlock(content: string, text: string): string | null {
  const header = readRssItemHeaderBlock(content)
  return header && joinRssItemFile({ ...header, textInCache: true }, `${text.trim()}\n`)
}
