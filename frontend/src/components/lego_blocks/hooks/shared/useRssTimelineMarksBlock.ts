import { useCallback, useMemo, useState } from 'react'
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'

/**
 * What was read in this visit to the timeline. An article seen or marked read here stays in the list until the reader
 * leaves (`sessionHandledIds`); one put back to unread is not marked again by itself (`unmarkedIds`).
 */
export function useRssTimelineMarksBlock({ onViewed, onMarkRead, onUnmarkRead }: {
  onViewed: (item: RssFeedItemBlock) => void
  onMarkRead: (items: RssFeedItemBlock[]) => void
  onUnmarkRead: (item: RssFeedItemBlock) => void
}) {
  const [sessionHandledIds, setSessionHandledIds] = useState<Set<string>>(new Set())

  const handleViewed = useCallback((item: RssFeedItemBlock) => {
    setSessionHandledIds(previous => new Set(previous).add(item.id))
    onViewed(item)
  }, [onViewed])

  const handleMarkRead = useCallback((items: RssFeedItemBlock[]) => {
    setSessionHandledIds(previous => new Set([...previous, ...items.map(item => item.id)]))
    onMarkRead(items)
  }, [onMarkRead])

  // Articles the reader put back to unread. Without this the card is still on
  // screen when the mark clears, so the auto-view observer would re-mark it
  // ~900ms later and the undo would look like it did nothing.
  const [unmarkedIds, setUnmarkedIds] = useState<Set<string>>(new Set())

  const handleUnmarkRead = useCallback((item: RssFeedItemBlock) => {
    setUnmarkedIds(previous => new Set(previous).add(item.id))
    setSessionHandledIds(previous => {
      if (!previous.has(item.id)) return previous
      const next = new Set(previous)
      next.delete(item.id)
      return next
    })
    onUnmarkRead(item)
  }, [onUnmarkRead])

  return { sessionHandledIds, unmarkedIds, handleViewed, handleMarkRead, handleUnmarkRead }
}

/** Picking several articles, to mark them read together. */
export function useRssTimelineSelectionBlock(entries: { item: RssFeedItemBlock }[]) {
  const [selectionMode, setSelectionMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  const toggleSelection = useCallback((id: string) => {
    setSelectedIds(previous => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const selectedItems = useMemo(() => entries
    .filter(entry => selectedIds.has(entry.item.id))
    .map(entry => entry.item), [entries, selectedIds])

  const leaveSelection = useCallback(() => {
    setSelectionMode(false)
    setSelectedIds(new Set())
  }, [])

  return { selectionMode, startSelection: () => setSelectionMode(true), selectedIds, toggleSelection, selectedItems, leaveSelection }
}
