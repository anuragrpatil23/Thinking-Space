// The feeds, as the app works on them: the sources and groups a person has, the marks they make on an article,
// and bringing a source up to date. How an article is kept in the vault is rssItemStoreBlock's.
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { findFreeNoteFilenameBlock } from '@/services/lego_blocks/integrations/freeNoteFilenameBlock'
import { isCertainlyMissingBlock, readIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { fetchRssFeedTextBlock } from '@/services/lego_blocks/integrations/rssFeedFetchBlock'
import { ensureRssArticleDirBlock, loadStoredRssItemsBlock, purgeOldRssItemsBlock, rssItemPathBlock, streamStoredRssItemsBlock, writeStoredRssItemBlock } from '@/services/lego_blocks/integrations/rssItemStoreBlock'
import { writeKeepingUnknownBlock } from '@/services/lego_blocks/integrations/writeKeepingUnknownBlock'
import { tellFailureBlock } from '@/services/lego_blocks/units/debugLogBlock'
import {
  generateFeedIdBlock,
  generateGroupIdBlock,
  normalizeRssFeedPreferencesBlock,
  type RssAiSummaryBlock,
  type RssFeedConfigBlock,
  type RssFeedGroupBlock,
  type RssFeedItemBlock,
  type RssFeedPreferencesBlock,
  type RssFeedResultBlock,
} from '@/services/lego_blocks/units/rssFeedBlock'
import { parseRssFeedBlock } from '@/services/lego_blocks/units/rssFeedParseBlock'
import { fillRssItemFileBlock, patchRssItemFileBlock, serializeRssItemFileBlock } from '@/services/lego_blocks/units/rssItemFileBlock'
import { getRssRetentionDaysBlock } from '@/services/lego_blocks/units/rssRetentionBlock'
import { inTurnBlock } from '@/services/lego_blocks/units/tabWritesBlock'
import { STORAGE_KEYS, getJsonStorageItem, setJsonStorageItem } from '@/services/lego_blocks/units/storageKeyBlock'

// ---------------------------------------------------------------------------
// The sources, groups and preset tags: one file in the vault, so they sync across devices
// ---------------------------------------------------------------------------

const RSS_DIR = '.thinking-space/preferences'
const RSS_FILE = `${RSS_DIR}/rss-feeds.json`

async function ensureRssDirOrch(): Promise<void> {
  const fs = getVaultFS()
  try { await fs.mkdir('.thinking-space') } catch { /* exists */ }
  try { await fs.mkdir(RSS_DIR) } catch { /* exists */ }
}

export async function readRssFeedPreferencesOrch(): Promise<RssFeedPreferencesBlock> {
  return prefsToChangeOrch().catch(() => normalizeRssFeedPreferencesBlock(null))
}

/** Throws when the file is there and cannot be read: a change to nothing would replace every feed in it. */
export async function prefsToChangeOrch(): Promise<RssFeedPreferencesBlock> {
  const fs = getVaultFS()
  const raw = await readIfThereBlock(fs, RSS_FILE)
  if (raw !== null) return normalizeRssFeedPreferencesBlock(JSON.parse(raw))
  const legacy = getJsonStorageItem<RssFeedConfigBlock[]>(STORAGE_KEYS.rssFeedConfigs, [])
  if (legacy.length > 0) {
    const prefs = normalizeRssFeedPreferencesBlock(legacy)
    try {
      await ensureRssDirOrch()
      await fs.write(RSS_FILE, JSON.stringify(prefs, null, 2))
      setJsonStorageItem(STORAGE_KEYS.rssFeedConfigs, [])
    } catch { /* the next read tries the move again */ }
    return prefs
  }
  return normalizeRssFeedPreferencesBlock(null)
}

async function writeRssFeedPreferencesOrch(prefs: RssFeedPreferencesBlock): Promise<void> {
  await ensureRssDirOrch()
  await writeKeepingUnknownBlock(getVaultFS(), RSS_FILE, normalizeRssFeedPreferencesBlock, prefs, raw => (Array.isArray(raw) ? { feeds: raw } : raw))
}

/** Changes the file as it is on disk now, one change after another, in every window: two at once would each keep the other's old list. */
function changePrefsOrch<T>(change: (prefs: RssFeedPreferencesBlock) => T): Promise<T> {
  return inTurnBlock(RSS_FILE, async () => {
    const prefs = await prefsToChangeOrch()
    const result = change(prefs)
    await writeRssFeedPreferencesOrch(prefs)
    return result
  })
}

export async function readRssFeedConfigsOrch(): Promise<RssFeedConfigBlock[]> {
  const prefs = await readRssFeedPreferencesOrch()
  return prefs.feeds
}

export async function addRssFeedOrch(
  url: string,
  title?: string,
  groupId?: string | null,
): Promise<RssFeedConfigBlock> {
  const entry: RssFeedConfigBlock = {
    id: generateFeedIdBlock(),
    url: url.trim(),
    title: title?.trim() || domainLabel(url),
    groupId: groupId ?? null,
  }
  await changePrefsOrch((prefs) => { prefs.feeds.push(entry) })
  await ensureRssArticleDirBlock(entry.id)
  return entry
}

/**
 * A source filled by an outside tool (a sync step, a script that logs in):
 * added to the sources under a fixed id if it is not there yet. The app shows
 * its cache and never fetches the URL.
 */
export async function ensureExternalRssFeedOrch(id: string, url: string, title: string): Promise<void> {
  const isThere = (prefs: RssFeedPreferencesBlock) => prefs.feeds.some(f => f.id === id)
  if (!isThere(await prefsToChangeOrch())) {
    await changePrefsOrch((prefs) => {
      if (!isThere(prefs)) prefs.feeds.push({ id, url, title, groupId: null, fetchedExternally: true, inMergedViews: 'show' })
    })
  }
  await ensureRssArticleDirBlock(id)
}

/**
 * Writes an outside tool's items into a source's cache: only those not there
 * already, so what was read, kept or dismissed stays as it is. Returns how
 * many were new.
 */
export async function writeExternalRssItemsOrch(feedId: string, feedTitle: string, items: RssFeedItemBlock[]): Promise<number> {
  const fs = getVaultFS()
  let added = 0
  for (const item of items) {
    const path = rssItemPathBlock(item.id, feedId)
    if (!(await isCertainlyMissingBlock(fs, path))) continue // its read marks are in it
    await writeStoredRssItemBlock(feedId, feedTitle, { ...item, textInCache: true })
    added++
  }
  return added
}

export async function removeRssFeedOrch(feedId: string): Promise<void> {
  await changePrefsOrch((prefs) => {
    prefs.feeds = prefs.feeds.filter(c => c.id !== feedId)
  })
}

export async function updateRssFeedOrch(
  feedId: string,
  patch: Partial<Pick<RssFeedConfigBlock, 'url' | 'title' | 'groupId' | 'inMergedViews' | 'trust'>>,
): Promise<void> {
  await changePrefsOrch((prefs) => {
    prefs.feeds = prefs.feeds.map(c =>
      c.id === feedId ? { ...c, ...patch } : c,
    )
  })
}

export async function addRssFeedGroupOrch(
  name: string,
  parentGroupId?: string | null,
): Promise<RssFeedGroupBlock> {
  const group: RssFeedGroupBlock = {
    id: generateGroupIdBlock(),
    name: name.trim(),
    parentGroupId: parentGroupId ?? null,
  }
  await changePrefsOrch((prefs) => { prefs.groups.push(group) })
  return group
}

export async function removeRssFeedGroupOrch(groupId: string): Promise<void> {
  await changePrefsOrch((prefs) => {
    // Collect group + all descendant groups
    const idsToRemove = new Set<string>()
    function collect(id: string) {
      idsToRemove.add(id)
      for (const g of prefs.groups) {
        if (g.parentGroupId === id) collect(g.id)
      }
    }
    collect(groupId)
    prefs.groups = prefs.groups.filter(g => !idsToRemove.has(g.id))
    // Ungroup feeds that were in removed groups
    prefs.feeds = prefs.feeds.map(f =>
      f.groupId && idsToRemove.has(f.groupId) ? { ...f, groupId: null } : f,
    )
  })
}

export async function updateRssFeedGroupOrch(
  groupId: string,
  patch: Partial<Pick<RssFeedGroupBlock, 'name' | 'parentGroupId'>>,
): Promise<void> {
  await changePrefsOrch((prefs) => {
    prefs.groups = prefs.groups.map(g =>
      g.id === groupId ? { ...g, ...patch } : g,
    )
  })
}

export async function updateRssPresetTagsOrch(
  presetTags: string[],
  tagColors: Record<string, string>,
): Promise<void> {
  await changePrefsOrch((prefs) => {
    prefs.presetTags = presetTags
    prefs.tagColors = tagColors
  })
}

// ---------------------------------------------------------------------------
// What the reader does with an article. Its file in the vault is the only record of it across devices
// ---------------------------------------------------------------------------

const toldUnkept = new Set<string>()

/** `story`, where the caller has it: one whose file is gone (cleaned up while on screen) is kept again with the mark. */
async function patchRssItemFrontmatterOrch(
  itemId: string,
  patch: Record<string, unknown>,
  story?: RssFeedItemBlock,
): Promise<void> {
  // One after another: a story is saved while it is being marked as seen, and its file may take seconds to come down.
  await inTurnBlock(rssItemPathBlock(itemId), () => patchInTurnOrch(itemId, patch, story))
}

async function patchInTurnOrch(itemId: string, patch: Record<string, unknown>, story?: RssFeedItemBlock): Promise<void> {
  const fs = getVaultFS()
  const path = rssItemPathBlock(itemId)
  try {
    const content = await fs.read(path)
    const patched = patchRssItemFileBlock(content, patch)
    // The mark was made and then dropped: never silently.
    if ('problem' in patched) {
      tellFailureBlock(patched.problem === 'no-header'
        ? 'What you marked in this story could not be saved: its file in your folder has lost its header.'
        : 'What you marked in this story could not be saved: its file in your folder has a header that cannot be read.', patched.error ?? path, 'Feed')
      return
    }
    await fs.write(path, patched.content, { expected: content })
  } catch (error) {
    if (await fs.exists(path).catch(() => true)) {
      tellFailureBlock('What you marked in this story could not be saved to your folder.', error, 'Feed')
    } else if (story) {
      const feedId = itemId.split('::')[0]
      await ensureRssArticleDirBlock(feedId)
      const feed = (await readRssFeedConfigsOrch().catch(() => [])).find(config => config.id === feedId)
      await writeStoredRssItemBlock(feedId, feed?.title ?? feedId, { ...story, ...patch }).catch(failure =>
        tellFailureBlock('What you marked in this story could not be saved to your folder.', failure, 'Feed'))
    } else if (patch.dismissedAt && !toldUnkept.has(itemId)) {
      toldUnkept.add(itemId)
      tellFailureBlock('This story is no longer kept in your folder, so it may come back as unread.', error, 'Feed')
    } else console.warn(`[rss] could not persist state for ${itemId}`, error)
  }
}

/**
 * Give a cached article its full text (from the library): the body is
 * replaced and `textInCache: true` set, every other frontmatter field kept.
 * Returns false when the article is not in the cache.
 */
export async function setRssItemFullTextOrch(itemId: string, text: string): Promise<boolean> {
  const fs = getVaultFS()
  const path = rssItemPathBlock(itemId)
  return inTurnBlock(path, async () => {
    let content: string
    try {
      content = await fs.read(path)
    } catch {
      return false
    }
    const filled = fillRssItemFileBlock(content, text)
    if (filled === null) return false
    await fs.write(path, filled, { expected: content })
    return true
  })
}

/** Record the AI's summary of a cached article in its frontmatter. */
export async function setRssItemAiSummaryOrch(itemId: string, summary: RssAiSummaryBlock): Promise<void> {
  await patchRssItemFrontmatterOrch(itemId, {
    aiSummary: summary.text,
    aiSummaryModel: summary.model,
    aiSummaryVersion: summary.version,
    aiSummaryAt: summary.at,
    ...(summary.storyKey ? { aiStoryKey: summary.storyKey } : {}),
  })
}

/** One cached article by its id, or null when it is not in the cache. */
export async function loadRssItemByIdOrch(itemId: string): Promise<RssFeedItemBlock | null> {
  const feedId = itemId.split('::')[0]
  if (!feedId) return null
  const items = await loadStoredRssItemsBlock(feedId, [itemId])
  return items.get(itemId) ?? null
}

async function updateRssItemStateOrch(
  itemId: string,
  patch: { viewedAt?: string | null; dismissedAt?: string | null },
): Promise<void> {
  const read = Boolean(patch.viewedAt || patch.dismissedAt)
  await patchRssItemFrontmatterOrch(itemId, { ...patch, read })
}

export async function updateRssItemMetaOrch(
  item: RssFeedItemBlock,
  patch: { tags?: string[]; keep?: boolean; important?: boolean },
): Promise<void> {
  await patchRssItemFrontmatterOrch(item.id, patch as Record<string, unknown>, item)
}

/**
 * Moves an RSS article file from the RSS articles dir to a vault folder chosen
 * by the user. All frontmatter (tags, keep, important, link, etc.) is preserved.
 * Returns the new vault-relative path. Throws, with nothing moved, when the file is
 * there and cannot be read: what was written in it would go.
 */
export async function moveRssArticleToVaultOrch(
  item: RssFeedItemBlock,
  destinationFolderPath: string,
): Promise<string> {
  const sourcePath = rssItemPathBlock(item.id)
  // After a tag or a mark that is still being written: it goes along
  return inTurnBlock(sourcePath, () => moveInTurnOrch(item, sourcePath, destinationFolderPath))
}

async function moveInTurnOrch(item: RssFeedItemBlock, sourcePath: string, destinationFolderPath: string): Promise<string> {
  const fs = getVaultFS()
  // An article that was never stored is made from what the feed said
  const content = await readIfThereBlock(fs, sourcePath)
    ?? serializeRssItemFileBlock(item, item.feedId, new Date().toISOString())

  // Build a readable destination filename from the article title.
  const safeTitle = item.title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'article'
  const shortHash = item.id.split('::')[1]?.slice(0, 6) ?? Date.now().toString(36)
  // The same article can have been moved here before, and written in since
  const filename = await findFreeNoteFilenameBlock(destinationFolderPath, `${safeTitle}-${shortHash}.md`)
  if (!filename) throw new Error('No free name for this article could be found in that folder. Nothing was moved.')
  const destPath = `${destinationFolderPath}/${filename}`

  await fs.create(destPath, content)
  try { await fs.delete(sourcePath) } catch { /* already gone */ }

  return destPath
}

export async function removeRssItemsOrch(itemIds: string[]): Promise<void> {
  const fs = getVaultFS()
  await Promise.all(itemIds.map(async itemId => {
    const path = rssItemPathBlock(itemId)
    await inTurnBlock(path, () => fs.delete(path)).catch(() => undefined) // already gone
  }))
}

/** Write an article's read state as ONE fact: all three fields, one timestamp,
 *  or all three cleared. Reels needs no distinction between a glance and a
 *  decision — a card owns the screen and the swipe is the decision — and the
 *  three fields disagreeing is what let an article get stuck: guards keyed on
 *  `dismissedAt` turned "already partly marked" into "can never be marked". */
export async function setRssItemsReadStateOrch(itemIds: string[], at: string | null): Promise<void> {
  await Promise.all(itemIds.map(itemId => patchRssItemFrontmatterOrch(itemId, {
    read: at !== null,
    viewedAt: at,
    dismissedAt: at,
  })))
}

export async function markRssItemsReadOrch(itemIds: string[]): Promise<void> {
  const dismissedAt = new Date().toISOString()
  await Promise.all(itemIds.map(itemId => updateRssItemStateOrch(itemId, { dismissedAt })))
}

/** Automatic, meaningful on-screen exposure. Kept separate from an explicit
 * dismissal so the timeline can be effortless without pretending a glance was
 * a deliberate skip. */
export async function markRssItemViewedOrch(itemId: string): Promise<void> {
  await updateRssItemStateOrch(itemId, { viewedAt: new Date().toISOString() })
}

/**
 * Put an article back to unread.
 *
 * Clears BOTH timestamps, not just the explicit dismissal: `read` is the
 * projection of `viewedAt || dismissedAt`, so leaving an automatic view behind
 * would silently keep the article read and make the undo look broken. Scrolling
 * past an article marks it viewed, so this is the only way back from a mark the
 * reader never intended.
 */
export async function unmarkRssItemReadOrch(itemId: string): Promise<void> {
  await updateRssItemStateOrch(itemId, { viewedAt: null, dismissedAt: null })
}

// ---------------------------------------------------------------------------
// Bringing a source up to date
// ---------------------------------------------------------------------------

export async function fetchAndParseRssFeedOrch(
  config: RssFeedConfigBlock,
  options?: {
    onStoredResult?: (result: RssFeedResultBlock) => void
    onStoredPage?: (result: RssFeedResultBlock) => void
    /** The retained backlog has been streamed in full. */
    onStoredDone?: () => void
  },
): Promise<RssFeedResultBlock> {
  // On iOS, Capacitor can surface raw readdir plugin errors for missing folders
  // even when the rejection is handled. Create the per-feed cache directory first.
  await ensureRssArticleDirBlock(config.id)
  if (config.fetchedExternally) {
    // Filled by an outside tool: the cache is the whole feed. Fetching the URL
    // would only return a login page or a refusal.
    const stored = await loadStoredRssItemsBlock(config.id)
    const withText = new Map([...stored].map(([id, item]) => [id, { ...item, textInCache: true }]))
    return buildStoredResultBlock(config, withText, null)
  }
  try {
    const response = await fetchRssFeedTextBlock(config.url)
    if (response.status < 200 || response.status >= 300) {
      const storedItems = await loadStoredRssItemsBlock(config.id)
      return buildStoredResultBlock(config, storedItems, `HTTP ${response.status}`)
    }

    const parsed = parseRssFeedBlock(response.body, config.id)
    const feedTitle = parsed.title || config.title

    // Fetch/parse first; then only hydrate durable state for articles the feed
    // still publishes. The old path eagerly opened every retained markdown
    // file (often hundreds per feed) before showing one row.
    const storedItems = await loadStoredRssItemsBlock(config.id, parsed.items.map(item => item.id))
    options?.onStoredResult?.(buildStoredResultBlock(config, storedItems, null))
    const liveItems = parsed.items.map(item => {
      const stored = storedItems.get(item.id)
      const viewedAt = stored?.viewedAt ?? null
      const dismissedAt = stored?.dismissedAt ?? null
      return {
        ...item,
        read: Boolean(viewedAt || dismissedAt),
        viewedAt,
        dismissedAt,
        tags: stored?.tags ?? [],
        keep: stored?.keep ?? false,
        important: stored?.important ?? false,
        // Full text an outside tool wrote into the cache beats the feed's summary.
        ...(stored?.textInCache ? { textInCache: true, description: stored.description } : {}),
        ...(stored?.aiSummary ? { aiSummary: stored.aiSummary } : {}),
      }
    })

    // Persist new articles to vault (don't overwrite existing — preserves user edits).
    const newItems = liveItems.filter(item => !storedItems.has(item.id))
    if (newItems.length > 0) {
      await ensureRssArticleDirBlock(config.id)
      await Promise.all(newItems.map(item => writeStoredRssItemBlock(config.id, feedTitle, item)))
    }

    // Backfill lead images onto articles persisted before `imageUrl` existed.
    // Only reaches articles the publisher still lists: the stored body was
    // stripped to plain text before it was written, so an older article's
    // <img> is gone for good and cannot be recovered from the cache. Patching
    // one field keeps any user edits to the rest of the frontmatter.
    // Fire-and-forget — this must never delay the first paint.
    const imageBackfill = liveItems.filter(item => {
      const stored = storedItems.get(item.id)
      return Boolean(stored && !stored.imageUrl && item.imageUrl)
    })
    if (imageBackfill.length > 0) {
      void Promise.all(imageBackfill.map(item =>
        patchRssItemFrontmatterOrch(item.id, { imageUrl: item.imageUrl }),
      ))
    }

    sortByPubDateDesc(liveItems)

    // Purge old articles in the background — doesn't block the UI.
    void purgeOldRssItemsBlock(config.id, getRssRetentionDaysBlock())

    // Restore the retained backlog opportunistically. The panel merges these
    // pages as they arrive, so a 1,000-item inbox remains intact without the
    // old eager all-file load on opening the reader.
    if (options?.onStoredPage) {
      void streamStoredRssItemsBlock(config.id, (items) => {
        options.onStoredPage?.({ feedId: config.id, feedTitle, items, error: null })
      }).then(() => options.onStoredDone?.(), () => undefined)
    }

    return { feedId: config.id, feedTitle, items: liveItems, error: null }
  } catch (err) {
    // Offline is the only time we pay the full cache read. It preserves the
    // previous offline reader without taxing the normal online timeline.
    const storedItems = await loadStoredRssItemsBlock(config.id)
    if (storedItems.size > 0) {
      return buildStoredResultBlock(config, storedItems, err instanceof Error ? err.message : 'Fetch failed')
    }
    return {
      feedId: config.id,
      feedTitle: config.title,
      items: [],
      error: err instanceof Error ? err.message : 'Failed to fetch feed',
    }
  }
}

function buildStoredResultBlock(
  config: RssFeedConfigBlock,
  storedItems: Map<string, RssFeedItemBlock>,
  error: string | null,
): RssFeedResultBlock {
  const items = [...storedItems.values()]
  sortByPubDateDesc(items)
  return { feedId: config.id, feedTitle: config.title, items, error }
}

function sortByPubDateDesc(items: RssFeedItemBlock[]): void {
  items.sort((a, b) => {
    if (!a.pubDate && !b.pubDate) return 0
    if (!a.pubDate) return 1
    if (!b.pubDate) return -1
    return new Date(b.pubDate).getTime() - new Date(a.pubDate).getTime()
  })
}

function domainLabel(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, '') }
  catch { return 'Feed' }
}
