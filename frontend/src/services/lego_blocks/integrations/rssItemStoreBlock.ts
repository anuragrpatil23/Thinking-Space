// The articles kept in the vault: one folder for each feed, one file for each article. Reads them (through the
// index of parsed articles where files have not changed), writes new ones and clears out old ones.
import { getVaultFS, type VaultFileStatBlock } from '@/services/lego_blocks/integrations/fsBlock'
import { pruneRssArticleIndexBlock, readRssArticleIndexBlock, writeRssArticleIndexBlock } from '@/services/lego_blocks/integrations/rssArticleIndexBlock'
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { parseRssItemFileBlock, readRssItemHeaderBlock, rssItemFilenameBlock, serializeRssItemFileBlock } from '@/services/lego_blocks/units/rssItemFileBlock'
import { mergeStoredRssItemsBlock } from '@/services/lego_blocks/units/rssItemStateBlock'
import { markPurgedBlock, purgeDueBlock } from '@/services/lego_blocks/units/rssPurgeDueBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'

const RSS_ARTICLES_DIR = '.thinking-space/rss-feeds'

/** An article's file. Its id begins with its feed's, unless the caller says which feed keeps it. */
export function rssItemPathBlock(itemId: string, feedId = itemId.split('::')[0]): string {
  return `${RSS_ARTICLES_DIR}/${feedId}/${rssItemFilenameBlock(itemId)}`
}

export async function ensureRssArticleDirBlock(feedId: string): Promise<void> {
  const fs = getVaultFS()
  try { await fs.mkdir('.thinking-space') } catch { /* exists */ }
  try { await fs.mkdir(RSS_ARTICLES_DIR) } catch { /* exists */ }
  try { await fs.mkdir(`${RSS_ARTICLES_DIR}/${feedId}`) } catch { /* exists */ }
}

/** A feed folder's article files, with their mtimes when the backend can list them cheaply. */
interface StoredFiles {
  files: string[]
  stats: Map<string, VaultFileStatBlock> | null
}

function indexKey(path: string): string {
  return `${getStoredVaultRoot() ?? ''}|${path}`
}

/**
 * Read stored article files. With their stats, articles whose file is
 * unchanged since it was last parsed come from the article index
 * (rssArticleIndexBlock) and only the rest are read; what is read is indexed.
 * `onIndexed` gets the indexed ones first, before any file is read.
 */
async function readStoredFiles(
  dir: string,
  files: string[],
  stats: Map<string, VaultFileStatBlock> | null = null,
  onIndexed?: (items: RssFeedItemBlock[]) => void,
): Promise<Map<string, RssFeedItemBlock>> {
  const fs = getVaultFS()
  const result = new Map<string, RssFeedItemBlock>()
  const feedKey = indexKey(dir.slice(RSS_ARTICLES_DIR.length + 1))
  let toRead = files
  const fresh: Array<{ key: string; feedKey: string; mtimeMs: number; size: number; item: RssFeedItemBlock }> = []
  if (stats) {
    const wanted = files.flatMap(name => {
      const st = stats.get(name)
      return st ? [{ name, key: indexKey(`${dir}/${name}`), mtimeMs: st.mtimeMs, size: st.size }] : []
    })
    const indexed = await readRssArticleIndexBlock(wanted)
    for (const w of wanted) {
      const item = indexed.get(w.key)
      if (!item) continue
      const existing = result.get(item.id)
      result.set(item.id, existing ? mergeStoredRssItemsBlock(existing, item) : item)
    }
    const hit = new Set(wanted.filter(w => indexed.has(w.key)).map(w => w.name))
    toRead = files.filter(name => !hit.has(name))
    if (onIndexed && result.size > 0) onIndexed([...result.values()])
  }
  // Capacitor filesystem calls resolve on the JS thread. Keep the work in
  // small batches so a large live window never monopolizes a scroll frame.
  for (let offset = 0; offset < toRead.length; offset += 8) {
    await Promise.all(toRead.slice(offset, offset + 8).map(async filename => {
      try {
        const content = await (fs.readAside ? fs.readAside(`${dir}/${filename}`) : fs.read(`${dir}/${filename}`))
        const item = parseRssItemFileBlock(content)
        if (!item?.id) return
        const st = stats?.get(filename)
        if (st) fresh.push({ key: indexKey(`${dir}/${filename}`), feedKey, mtimeMs: st.mtimeMs, size: st.size, item })
        // iCloud conflict copies ("abc 2.md") carry the same id with an older
        // snapshot. These batches resolve in parallel, so a plain set() let
        // whichever copy finished last win — and a stale one would resurrect a
        // read article as unread. Merge instead, in the direction that keeps
        // deliberate marks.
        const existing = result.get(item.id)
        result.set(item.id, existing ? mergeStoredRssItemsBlock(existing, item) : item)
      } catch { /* state file may not exist yet */ }
    }))
    if (offset + 8 < toRead.length) await new Promise<void>(resolve => window.setTimeout(resolve, 0))
  }
  if (fresh.length > 0) void writeRssArticleIndexBlock(fresh)
  return result
}

async function listStoredFiles(feedId: string): Promise<StoredFiles> {
  const fs = getVaultFS()
  const dir = `${RSS_ARTICLES_DIR}/${feedId}`
  if (fs.listFileStats) {
    try {
      const listed = (await fs.listFileStats(dir)).filter(f => f.name.endsWith('.md'))
      // Records of files that are gone are dropped from the index on the way
      void pruneRssArticleIndexBlock(indexKey(feedId), new Set(listed.map(f => indexKey(`${dir}/${f.name}`))))
      return { files: listed.map(f => f.name), stats: new Map(listed.map(f => [f.name, f])) }
    } catch { /* fall back to a plain listing */ }
  }
  try {
    const listed = await fs.list(dir)
    return { files: listed.files.filter(f => f.endsWith('.md')), stats: null }
  } catch {
    return { files: [], stats: null }
  }
}

export async function loadStoredRssItemsBlock(feedId: string, itemIds?: string[]): Promise<Map<string, RssFeedItemBlock>> {
  const dir = `${RSS_ARTICLES_DIR}/${feedId}`
  if (itemIds) {
    // A live RSS response normally contains a few dozen items; reading their
    // state is cheap. Reading every retained item on every panel open was not.
    return readStoredFiles(dir, [...new Set(itemIds.map(rssItemFilenameBlock))])
  }
  const { files, stats } = await listStoredFiles(feedId)
  return readStoredFiles(dir, files, stats)
}

/** Hydrate cached, feed-expired articles only after the live window is usable.
 * The backlog is important (especially unread items), but it must never block
 * the first scroll. Each page yields to the browser before the next begins. */
export async function streamStoredRssItemsBlock(
  feedId: string,
  onPage: (items: RssFeedItemBlock[]) => void,
): Promise<void> {
  const { files, stats } = await listStoredFiles(feedId)
  const dir = `${RSS_ARTICLES_DIR}/${feedId}`
  if (stats) {
    // Indexed articles arrive in one page at once; only changed or new files
    // are read, and those still in pages so the first scroll stays smooth
    const all = await readStoredFiles(dir, files, stats, onPage)
    if (all.size > 0) onPage([...all.values()])
    return
  }
  for (let offset = 0; offset < files.length; offset += 24) {
    const page = await readStoredFiles(dir, files.slice(offset, offset + 24))
    if (page.size > 0) onPage([...page.values()])
    // This is a bounded, active feed-hydration task—not a periodic poll. The
    // gap gives scrolling and input a frame between retained-cache pages.
    if (offset + 24 < files.length) await new Promise<void>(resolve => window.setTimeout(resolve, 120))
  }
}

export async function writeStoredRssItemBlock(
  feedId: string,
  feedTitle: string,
  item: RssFeedItemBlock,
): Promise<void> {
  const fs = getVaultFS()
  await fs.write(rssItemPathBlock(item.id, feedId), serializeRssItemFileBlock(item, feedTitle, new Date().toISOString()))
}

/**
 * Deletes stored articles for a feed that are older than retentionDays,
 * unless they have tags or `keep: true` / `important: true` in their frontmatter.
 * Called fire-and-forget after each fetch.
 */
export async function purgeOldRssItemsBlock(feedId: string, retentionDays: number): Promise<void> {
  if (retentionDays <= 0 || !purgeDueBlock(feedId)) return
  markPurgedBlock(feedId)
  const fs = getVaultFS()
  const dir = `${RSS_ARTICLES_DIR}/${feedId}`
  let files: string[]
  try {
    const listed = await fs.list(dir)
    files = listed.files.filter(f => f.endsWith('.md'))
  } catch {
    return // directory doesn't exist yet
  }

  const cutoffMs = Date.now() - retentionDays * 24 * 60 * 60 * 1000

  await Promise.all(files.map(async filename => {
    const path = `${dir}/${filename}`
    try {
      const content = await fs.read(path)
      const fm = readRssItemHeaderBlock(content)
      if (!fm) return

      // Never purge items the user has flagged
      const tags = Array.isArray(fm.tags) ? fm.tags : []
      if (tags.length > 0 || fm.keep === true || fm.important === true) return

      // Determine age from fetchedAt, falling back to pubDate
      const dateStr = typeof fm.fetchedAt === 'string' ? fm.fetchedAt
        : typeof fm.pubDate === 'string' ? fm.pubDate
        : null
      if (!dateStr) return // can't determine age, keep it safe

      const ageMs = new Date(dateStr).getTime()
      if (isNaN(ageMs) || ageMs >= cutoffMs) return // not old enough

      await fs.delete(path)
    } catch { /* skip files we can't read/delete */ }
  }))
}
