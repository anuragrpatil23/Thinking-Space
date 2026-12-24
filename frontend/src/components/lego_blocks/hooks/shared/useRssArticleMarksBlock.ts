import { useCallback, useEffect, useRef, useState } from 'react'
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { hasTagBlock } from '@/services/lego_blocks/units/tagBlock'
import { markRssItemViewedOrch, updateRssItemMetaOrch } from '@/services/orchestrators/rssFeedOrch'

/** How long an article has to stay open before we call it read. Arrow keys open
 *  articles as you move through the list, so merely being opened means nothing —
 *  only scrolling it or lingering on it does. */
const DWELL_TO_MARK_READ_MS = 5000

/** What a person says about an open article, and that it was read: its tags, kept, important, viewed. */
export function useRssArticleMarksBlock(item: RssFeedItemBlock, onItemUpdate: (updated: RssFeedItemBlock) => void) {
  const [tags, setTags] = useState<string[]>(item.tags ?? [])
  const [keep, setKeep] = useState(item.keep ?? false)
  const [important, setImportant] = useState(item.important ?? false)
  // The view stays from article to article: what belongs to one is set anew while drawing the next
  const [shownItemId, setShownItemId] = useState(item.id)
  if (shownItemId !== item.id) {
    setShownItemId(item.id)
    setTags(item.tags ?? [])
    setKeep(item.keep ?? false)
    setImportant(item.important ?? false)
  }

  // Read state is earned, not granted on open. Keyed by id so stepping to the
  // next article re-arms it, and so a re-render can't double-fire the write.
  const markedReadIdRef = useRef<string | null>(null)
  const markViewed = useCallback(() => {
    if (item.read || markedReadIdRef.current === item.id) return
    markedReadIdRef.current = item.id
    const viewedAt = new Date().toISOString()
    void markRssItemViewedOrch(item.id)
    onItemUpdate({ ...item, tags, keep, important, read: true, viewedAt })
  }, [item, tags, keep, important, onItemUpdate])

  // Dwelling on an article counts as reading it. This is the only signal that
  // works for mouse readers too: scrolling happens inside the webview, where the
  // host document can't observe it.
  useEffect(() => {
    if (item.read) return
    const timer = setTimeout(markViewed, DWELL_TO_MARK_READ_MS)
    return () => { clearTimeout(timer) }
  }, [item.id, item.read, markViewed])

  const change = (next: { tags?: string[]; keep?: boolean; important?: boolean }) => {
    const marks = { tags, keep, important, ...next }
    setTags(marks.tags)
    setKeep(marks.keep)
    setImportant(marks.important)
    void updateRssItemMetaOrch(item, marks)
    onItemUpdate({ ...item, ...marks })
  }

  return {
    tags,
    keep,
    important,
    toggleKeep: () => change({ keep: !keep }),
    toggleImportant: () => change({ important: !important }),
    toggleTag: (tag: string) => change({ tags: hasTagBlock(tags, tag) ? tags.filter(t => t !== tag) : [...tags, tag] }),
    markViewed,
  }
}

export type RssArticleMarksBlock = ReturnType<typeof useRssArticleMarksBlock>
