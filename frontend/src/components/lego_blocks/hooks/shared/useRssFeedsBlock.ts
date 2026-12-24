import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'
import { startActivity } from '@/services/lego_blocks/units/backgroundActivityBlock'
import {
  fetchAndParseRssFeedOrch,
  markRssItemViewedOrch,
  markRssItemsReadOrch,
  setRssItemsReadStateOrch,
  prefsToChangeOrch,
  removeRssItemsOrch,
  unmarkRssItemReadOrch,
  updateRssItemMetaOrch,
} from '@/services/orchestrators/rssFeedOrch'
import { rssDuplicateItemsBlock } from '@/services/lego_blocks/units/rssDuplicateBlock'
import { rssReaderFeedsBlock, type RssFeedConfigBlock, type RssFeedItemBlock, type RssFeedPreferencesBlock, type RssFeedResultBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { dropRssFeedItemsBlock, patchRssFeedItemsBlock, rssReadStateNeedsWriteBlock, unionRssFeedItemsBlock } from '@/services/lego_blocks/units/rssItemStateBlock'
import {
  hasTagBlock,
  normalizeTagBlock,
  normalizeTagListBlock,
} from '@/services/lego_blocks/units/tagBlock'

/**
 * One feed store for every RSS surface.
 *
 * The reader mounts more than one panel (the inline explorer and the mobile
 * drawer), and each used to own a private copy of this state: two independent
 * fetches of every feed, two divergent read-state ledgers, and a full reload
 * every time a panel remounted. Article read/keep state also lived in the
 * panel, so the timeline and the compact list could disagree about the same
 * article.
 *
 * The store lives at module scope rather than in a context so it survives
 * unmounting — reopening the reader paints cached articles immediately instead
 * of showing a spinner and refetching.
 */

interface RssFeedsStateBlock {
  feeds: RssFeedResultBlock[]
  preferences: RssFeedPreferencesBlock | null
  loading: boolean
  refreshing: boolean
  /** Feeds whose network fetch is still outstanding — drives the per-feed spinner. */
  loadingFeedIds: Set<string>
  /** Articles read since the last explicit refresh. Keeps them pinned in the
   *  unread inbox so the list can't reshuffle mid-read. */
  sessionReadIds: Set<string>
  /** Whether any feed has ever been configured; distinguishes "empty" from "not loaded". */
  hasFeedsConfigured: boolean
  /** The list of feeds is there and could not be read: never the same as having none. */
  configError: string | null
}

/** A cached store older than this refetches in the background on remount. Not a
 *  timer — nothing polls; this is only consulted when a surface mounts. */
// Coming back after this long fetches every feed again (network only; the
// stored backlog is not re-read). Fifteen minutes: news does not need more.
const STALE_AFTER_MS = 15 * 60 * 1000
/** Feeds whose retained backlog has been streamed in this session. The backlog
 *  is every saved article file for the feed, read from the vault 24 at a time;
 *  it does not change under the reader, so later loads fetch the live feed
 *  only. Reading it on every load is what made returning to the app re-fetch
 *  the same days over and over, and kept the main thread busy doing it. */
const backlogStreamedFeedIds = new Set<string>()

/** How many feeds fetch concurrently. Network, XML parsing and native
 *  filesystem hydration all settle on the renderer, so an unbounded fan-out
 *  starves the first cards of frames. */
const FETCH_CONCURRENCY = 3

const EMPTY_STATE: RssFeedsStateBlock = {
  feeds: [],
  preferences: null,
  loading: true,
  refreshing: false,
  loadingFeedIds: new Set(),
  sessionReadIds: new Set(),
  hasFeedsConfigured: false,
  configError: null,
}

let state: RssFeedsStateBlock = EMPTY_STATE
const listeners = new Set<() => void>()
let loadRequestId = 0
let lastLoadedAt = 0
let loadedOnce = false

function getStateBlock(): RssFeedsStateBlock {
  return state
}

let notifyTimer: number | null = null

function notifyBlock(): void {
  if (notifyTimer !== null) {
    window.clearTimeout(notifyTimer)
    notifyTimer = null
  }
  for (const listener of listeners) listener()
}

/** `background` patches (a feed or a cached page arriving during a load) are
 *  coalesced: subscribers hear about them at most every BACKGROUND_NOTIFY_MS.
 *  Every notify rebuilds and re-sorts the reels deck and the timeline over
 *  every article, and a reload delivers one patch per feed and per cached
 *  page — on returning to the app that was a burst of full rebuilds on the
 *  main thread. Anything the reader did notifies at once, and carries any
 *  pending background change with it. */
function setStateBlock(patch: Partial<RssFeedsStateBlock>, background = false): void {
  state = { ...state, ...patch }
  if (!background) {
    notifyBlock()
    return
  }
  if (notifyTimer === null) notifyTimer = window.setTimeout(notifyBlock, BACKGROUND_NOTIFY_MS)
}
const BACKGROUND_NOTIFY_MS = 300

/** Re-key the store onto the configured feed list, keeping whatever each feed
 *  already holds. Feeds are never blanked: emptying them made the list collapse
 *  and regrow as workers reported in, which reads as instability and clamps
 *  every scroller back to the top. */
function alignFeedsToConfigBlock(
  feedConfigs: RssFeedConfigBlock[],
  override?: RssFeedResultBlock,
): RssFeedResultBlock[] {
  const byFeedId = new Map(state.feeds.map(feed => [feed.feedId, feed]))
  if (override) byFeedId.set(override.feedId, override)
  return feedConfigs.map(config => byFeedId.get(config.id) ?? {
    feedId: config.id,
    feedTitle: config.title,
    items: [],
    error: null,
  })
}

/** A freshly fetched result supersedes what is on screen, per article. */
function mergeFeedResultBlock(feedConfigs: RssFeedConfigBlock[], next: RssFeedResultBlock): void {
  const current = state.feeds.find(feed => feed.feedId === next.feedId)
  setStateBlock({
    feeds: alignFeedsToConfigBlock(feedConfigs, {
      ...next,
      items: unionRssFeedItemsBlock(current?.items ?? [], next.items, true),
    }),
  }, true)
}

/** A page of retained cache must not clobber the live copy or an optimistic
 *  update the reader just made. */
function mergeStoredPageBlock(feedConfigs: RssFeedConfigBlock[], page: RssFeedResultBlock): void {
  const current = state.feeds.find(feed => feed.feedId === page.feedId)
  const items = unionRssFeedItemsBlock(current?.items ?? [], page.items, false)
  // Nothing new in this page — don't churn the store and re-render every row.
  if (current && items.length === current.items.length) return
  setStateBlock({
    feeds: alignFeedsToConfigBlock(feedConfigs, {
      feedId: page.feedId,
      feedTitle: current?.feedTitle ?? page.feedTitle,
      items,
      error: current?.error ?? null,
    }),
  }, true)
}

/** Apply an optimistic patch to specific articles. */
function patchItemsBlock(itemIds: Iterable<string>, patch: Partial<RssFeedItemBlock>): void {
  const feeds = patchRssFeedItemsBlock(state.feeds, itemIds, patch)
  if (feeds !== state.feeds) setStateBlock({ feeds })
}

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------

/**
 * `clearReadSession` defaults to following `isRefresh`, but a background
 * refresh (returning to the app) must not clear it — that evicts everything the
 * reader just read out of the unread inbox and reshuffles the list under them.
 * Only an explicit refresh is that moment.
 */
export async function loadRssFeedsBlock(isRefresh = false, clearReadSession = isRefresh): Promise<void> {
  const requestId = ++loadRequestId
  setStateBlock(isRefresh ? { refreshing: true } : { loading: !loadedOnce })
  // Labelled so a main-thread stall during a reload names it (see
  // mainThreadStallBlock). Ambient: routine work, no banner of its own.
  const activity = startActivity({
    kind: 'generic',
    channel: 'ambient',
    label: 'Loading feeds…',
    detail: isRefresh ? 'Refresh' : 'Open',
  })
  try {
    const prefs = await prefsToChangeOrch().catch((error: unknown) => {
      if (requestId === loadRequestId) setStateBlock({ configError: error instanceof Error ? error.message : String(error) })
      return null
    })
    if (!prefs || requestId !== loadRequestId) return

    const feedConfigs = prefs.feeds
    setStateBlock({
      preferences: prefs,
      hasFeedsConfigured: feedConfigs.length > 0,
      configError: null,
      loading: false,
      loadingFeedIds: new Set(feedConfigs.map(config => config.id)),
      ...(clearReadSession ? { sessionReadIds: new Set<string>() } : {}),
    })
    setStateBlock({ feeds: alignFeedsToConfigBlock(feedConfigs) })

    let nextConfigIndex = 0
    const loadOne = async (): Promise<void> => {
      const config = feedConfigs[nextConfigIndex++]
      if (!config) return
      try {
        const streamBacklog = !backlogStreamedFeedIds.has(config.id)
        const result = await fetchAndParseRssFeedOrch(config, {
          onStoredResult: (storedResult) => {
            if (requestId !== loadRequestId) return
            mergeFeedResultBlock(feedConfigs, storedResult)
          },
          onStoredPage: streamBacklog
            ? (storedPage) => {
                if (requestId !== loadRequestId) return
                mergeStoredPageBlock(feedConfigs, storedPage)
              }
            : undefined,
          // Only a stream this load still owns counts: one cut short by a newer
          // load dropped its pages, so that load must stream again.
          onStoredDone: () => {
            if (requestId === loadRequestId) backlogStreamedFeedIds.add(config.id)
          },
        })
        if (requestId !== loadRequestId) return
        mergeFeedResultBlock(feedConfigs, result)
      } finally {
        if (requestId === loadRequestId && state.loadingFeedIds.has(config.id)) {
          const loadingFeedIds = new Set(state.loadingFeedIds)
          loadingFeedIds.delete(config.id)
          setStateBlock({ loadingFeedIds }, true)
        }
      }
      // Yield a frame between feeds so scrolling stays responsive during load.
      await new Promise<void>(resolve => window.setTimeout(resolve, 0))
      await loadOne()
    }
    await Promise.all(
      Array.from({ length: Math.min(FETCH_CONCURRENCY, feedConfigs.length) }, loadOne),
    )
  } finally {
    activity.end()
    if (requestId === loadRequestId) {
      loadedOnce = true
      lastLoadedAt = Date.now()
      setStateBlock({ loading: false, refreshing: false })
    }
  }
}

/** Called when a surface mounts. Loads once, then only refreshes a stale cache
 *  in the background — a remount never costs the reader a spinner. */
function ensureLoadedBlock(): void {
  if (!loadedOnce) {
    void loadRssFeedsBlock()
    return
  }
  if (Date.now() - lastLoadedAt > STALE_AFTER_MS) void loadRssFeedsBlock(true, false)
}

function onVisibilityChangeBlock(): void {
  // There is deliberately no polling (the reader is commonly open for a long
  // time on battery). Returning to the app is the natural moment to pull
  // vault-backed viewed/dismissed state written on another device.
  // Only when stale, like a remount: coming back after a glance at another app
  // re-fetched every feed and re-read its whole saved backlog each time.
  if (document.visibilityState === 'visible' && Date.now() - lastLoadedAt > STALE_AFTER_MS) {
    void loadRssFeedsBlock(true, false)
  }
}

function subscribeBlock(listener: () => void): () => void {
  listeners.add(listener)
  // One listener for every surface, registered with the first subscriber.
  if (listeners.size === 1) document.addEventListener('visibilitychange', onVisibilityChangeBlock)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) document.removeEventListener('visibilitychange', onVisibilityChangeBlock)
  }
}

// ---------------------------------------------------------------------------
// Mutations — vault write plus optimistic update, in one place
// ---------------------------------------------------------------------------

/**
 * The given articles plus every other copy of them the reader has — the same
 * article under another feed, or re-listed in the same one. Read state is
 * written to all copies at once; the merged views show one row per article and
 * would otherwise bring it back unread from the next copy.
 *
 * Copies in feeds kept out of the merged views are left alone: a tool reads
 * those, and what the reader has seen says nothing about what it has.
 */
function withDuplicatesBlock(items: RssFeedItemBlock[]): RssFeedItemBlock[] {
  const readerFeeds = rssReaderFeedsBlock(state.feeds, state.preferences)
  const readerFeedIds = new Set(readerFeeds.map(feed => feed.feedId))
  const own = items.filter(item => readerFeedIds.has(item.feedId))
  if (own.length === 0) return items
  return [...items, ...rssDuplicateItemsBlock(readerFeeds, own)]
}

/** Automatic, meaningful on-screen exposure — a glance, not a decision. */
export function markRssItemViewedBlock(item: RssFeedItemBlock): void {
  const pending = withDuplicatesBlock([item]).filter(copy => !copy.viewedAt && !copy.dismissedAt)
  if (pending.length === 0) return
  patchItemsBlock(pending.map(copy => copy.id), { viewedAt: new Date().toISOString(), read: true })
  for (const copy of pending) void markRssItemViewedOrch(copy.id)
}

/** Explicit, intentional dismissal. */
export function markRssItemsReadBlock(items: RssFeedItemBlock[]): void {
  const pending = withDuplicatesBlock(items).filter(item => !item.dismissedAt)
  if (pending.length === 0) return
  const ids = pending.map(item => item.id)
  patchItemsBlock(ids, { dismissedAt: new Date().toISOString(), read: true })
  void markRssItemsReadOrch(ids)
}

/**
 * Set read state as one atomic fact — `read`, `viewedAt` and `dismissedAt`
 * together — rather than as three fields that have to be kept in agreement.
 *
 * Deliberately has no "already dismissed, skip it" guard. The old guards were
 * keyed on `dismissedAt` alone, so an article carrying one field but not the
 * others was permanently unmarkable: every write path filtered it out before
 * it could be repaired. Filtering on the FULL target state instead makes this
 * both idempotent (repeat calls cost nothing) and self-healing (a half-written
 * article is fixed the next time it is passed).
 */
export function setRssItemsReadBlock(items: RssFeedItemBlock[], read: boolean): void {
  const stale = withDuplicatesBlock(items).filter(item => rssReadStateNeedsWriteBlock(item, read))
  if (stale.length === 0) return
  const at = read ? new Date().toISOString() : null
  const ids = stale.map(item => item.id)
  patchItemsBlock(ids, { read, viewedAt: at, dismissedAt: at })
  void setRssItemsReadStateOrch(ids, at)
}

export function markAllRssItemsReadBlock(feedId?: string): void {
  const items = state.feeds
    .filter(feed => !feedId || feed.feedId === feedId)
    .flatMap(feed => feed.items.filter(item => !item.read))
  markRssItemsReadBlock(items)
}

/** Undo a read mark — whether the reader made it or scrolling did. */
export function unmarkRssItemReadBlock(item: RssFeedItemBlock): void {
  const marked = withDuplicatesBlock([item]).filter(copy => copy.read || copy.viewedAt || copy.dismissedAt)
  if (marked.length === 0) return
  patchItemsBlock(marked.map(copy => copy.id), { viewedAt: null, dismissedAt: null, read: false })
  for (const copy of marked) void unmarkRssItemReadOrch(copy.id)
}

/** Add or remove one tag. Lives here rather than in a surface so every reader
 *  — article view, reels — writes tags through the same path. */
export function toggleRssItemTagBlock(item: RssFeedItemBlock, tag: string): void {
  const current = item.tags ?? []
  const tags = hasTagBlock(current, tag)
    ? current.filter(existing => normalizeTagBlock(existing).toLowerCase() !== normalizeTagBlock(tag).toLowerCase())
    : normalizeTagListBlock([...current, tag])
  patchItemsBlock([item.id], { tags })
  void updateRssItemMetaOrch(item, { tags })
}

export function toggleRssItemSavedBlock(item: RssFeedItemBlock): void {
  const keep = !item.keep
  patchItemsBlock([item.id], { keep })
  void updateRssItemMetaOrch(item, { keep })
}

/** Replaces an article wholesale — the reader owns tags/keep/important while
 *  it is open and reports the settled article back. */
export function replaceRssItemBlock(updated: RssFeedItemBlock): void {
  let changed = false
  let previous: RssFeedItemBlock | undefined
  const feeds = state.feeds.map(feed => {
    const current = feed.items.find(item => item.id === updated.id)
    if (!current) return feed
    previous = current
    changed = true
    return { ...feed, items: feed.items.map(item => (item.id === updated.id ? updated : item)) }
  })
  // Pin anything that just became read into the unread inbox for the rest of
  // this session, so the list doesn't reshuffle under the reader.
  const sessionReadIds = updated.read && !state.sessionReadIds.has(updated.id)
    ? new Set(state.sessionReadIds).add(updated.id)
    : state.sessionReadIds
  if (changed || sessionReadIds !== state.sessionReadIds) setStateBlock({ feeds, sessionReadIds })
  // The reader wrote this copy itself; carry a change of read state to the
  // other copies of the article.
  if (previous && previous.read !== updated.read) {
    const copies = withDuplicatesBlock([updated])
      .filter(copy => copy.id !== updated.id && rssReadStateNeedsWriteBlock(copy, updated.read))
    if (copies.length > 0) {
      const at = updated.read ? new Date().toISOString() : null
      const ids = copies.map(copy => copy.id)
      patchItemsBlock(ids, { read: updated.read, viewedAt: at, dismissedAt: at })
      void setRssItemsReadStateOrch(ids, at)
    }
  }
}

export function removeRssItemsBlock(itemIds: string[]): void {
  if (itemIds.length === 0) return
  setStateBlock({ feeds: dropRssFeedItemsBlock(state.feeds, itemIds) })
  void removeRssItemsOrch(itemIds)
}

/** Drops an article from the store without deleting it — used when the reader
 *  moves one into the vault, where it now lives as a normal note. */
export function forgetRssItemBlock(itemId: string): void {
  setStateBlock({ feeds: dropRssFeedItemsBlock(state.feeds, [itemId]) })
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * An opened article, with what was written about it since: the AI may read a story, or a tool fill in its
 * text, while it is open. A reader holds the copy it was given; without this the summary showed in the
 * list only, and saving a tag wrote the old copy back over it (2026-12-22).
 */
export function useLiveRssItemBlock(opened: RssFeedItemBlock): RssFeedItemBlock {
  const live = useSyncExternalStore(subscribeBlock, useCallback(
    () => state.feeds.find(feed => feed.feedId === opened.feedId)?.items.find(item => item.id === opened.id),
    [opened.feedId, opened.id],
  ))
  return useMemo(() => {
    const newSummary = live?.aiSummary && live.aiSummary.at > (opened.aiSummary?.at ?? '')
    const newText = live?.textInCache && !opened.textInCache
    if (!newSummary && !newText) return opened
    return { ...opened, ...(newSummary ? { aiSummary: live.aiSummary } : {}), ...(newText ? { textInCache: true, description: live.description } : {}) }
  }, [live, opened])
}

export interface UseRssFeedsBlockResult extends RssFeedsStateBlock {
  /** Explicit user refresh — this is the moment read articles leave the inbox. */
  refresh: () => void
}

export function useRssFeedsBlock(): UseRssFeedsBlockResult {
  const snapshot = useSyncExternalStore(subscribeBlock, getStateBlock, getStateBlock)
  useEffect(() => { ensureLoadedBlock() }, [])
  return { ...snapshot, refresh: refreshRssFeedsBlock }
}

function refreshRssFeedsBlock(): void {
  void loadRssFeedsBlock(true)
}
