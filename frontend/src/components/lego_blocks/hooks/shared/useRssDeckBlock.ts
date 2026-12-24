import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { buildRssDeckEntriesBlock, type RssDeckFilterBlock } from '@/services/lego_blocks/units/rssDeckBlock'
import type { RssFeedResultBlock } from '@/services/lego_blocks/units/rssFeedBlock'

const DECK_FILTER_KEY = 'ltm-rss-reels-filter'
const DECK_SOURCES_KEY = 'ltm-rss-reels-sources'

/* Which articles are in the reels deck, and the two choices that decide it.
   Changing either makes a new deck: the caller restarts the reader's place. */
export function useRssDeckBlock(feeds: RssFeedResultBlock[]) {
  const [filter, setFilter] = useState<RssDeckFilterBlock>(() => {
    try {
      const saved = localStorage.getItem(DECK_FILTER_KEY)
      if (saved === 'all' || saved === 'unread') return saved
    } catch { /* storage is optional */ }
    return 'all'
  })

  // Membership is an ADMISSION SET, not a live predicate. Once an article is in
  // the deck it stays until the filter changes, so reading a card never removes
  // it from under the reader. Admission also has to be incremental: cached
  // backlog pages stream in for seconds after open, and a snapshot taken at
  // mount would miss them.
  const admittedRef = useRef<Set<string>>(new Set())
  const [admissionTick, setAdmissionTick] = useState(0)

  // Source filter. Empty means every source — an explicit "all" member would
  // have to be kept in sync as feeds come and go.
  const [selectedSources, setSelectedSources] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(DECK_SOURCES_KEY)
      if (raw) return new Set(JSON.parse(raw) as string[])
    } catch { /* storage is optional */ }
    return new Set()
  })

  const sources = useMemo(
    () => feeds.map(feed => ({ id: feed.feedId, title: feed.feedTitle })),
    [feeds],
  )

  const allEntries = useMemo(() => buildRssDeckEntriesBlock(feeds, selectedSources), [feeds, selectedSources])

  useEffect(() => {
    let admittedAny = false
    for (const entry of allEntries) {
      if (admittedRef.current.has(entry.item.id)) continue
      // `unread` admits on the state the article had when it first appeared —
      // that is what makes the pile drain monotonically instead of churning.
      if (filter === 'unread' && entry.item.read) continue
      admittedRef.current.add(entry.item.id)
      admittedAny = true
    }
    if (admittedAny) setAdmissionTick(tick => tick + 1)
  }, [allEntries, filter])

  const entries = useMemo(
    () => allEntries.filter(entry => admittedRef.current.has(entry.item.id)),
    // admissionTick is the dependency that matters — admittedRef is a ref so
    // that admission does not re-run this memo mid-pass.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allEntries, admissionTick],
  )

  /** Rebuilding membership is the one thing that may reorder the deck under the
   *  reader, so it happens only on an explicit change to what the deck is of. */
  const empty = useCallback(() => {
    admittedRef.current = new Set()
    setAdmissionTick(tick => tick + 1)
  }, [])

  const changeFilter = useCallback((next: RssDeckFilterBlock) => {
    empty()
    setFilter(next)
    try { localStorage.setItem(DECK_FILTER_KEY, next) } catch { /* optional */ }
  }, [empty])

  const toggleSource = useCallback((feedId: string | null) => {
    setSelectedSources(current => {
      // null is the "All sources" chip — it clears rather than selecting every
      // id, so a newly added feed is included by default.
      const next = feedId === null
        ? new Set<string>()
        : new Set(current)
      if (feedId !== null) {
        if (next.has(feedId)) next.delete(feedId)
        else next.add(feedId)
      }
      try { localStorage.setItem(DECK_SOURCES_KEY, JSON.stringify([...next])) } catch { /* optional */ }
      return next
    })
    empty()
  }, [empty])

  return { entries, filter, changeFilter, sources, selectedSources, toggleSource }
}

export type RssDeckStateBlock = ReturnType<typeof useRssDeckBlock>
