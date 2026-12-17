import { useCallback, useState } from 'react'

const read = (key: string): string | null => {
  try { return localStorage.getItem(key) } catch { return null }
}
const write = (key: string, value: string): void => {
  try { localStorage.setItem(key, value) } catch { /* storage is optional */ }
}

/**
 * How F9's list is narrowed and grouped, remembered on this device.
 *
 * - Readable or Other, like a mail app's Focused / Other: the articles the app
 *   can show in full, or the teasers and dead links. Every view and count follows.
 * - Unread: only unread stories. Those read since the last refresh stay, so the
 *   list does not shift while reading.
 * - Some sources only, across every day.
 * - Each day by source (as it arrived) or by theme (as the AI sorted it).
 */
export function useRssListChoicesBlock() {
  const [readableTab, setReadableTab] = useState<'readable' | 'other'>(() => (read('ltm-rss-readable-tab') === 'other' ? 'other' : 'readable'))
  const chooseReadableTab = useCallback((tab: 'readable' | 'other') => {
    setReadableTab(tab)
    write('ltm-rss-readable-tab', tab)
  }, [])
  const [unreadOnly, setUnreadOnly] = useState(() => read('ltm-rss-unread-only') === '1')
  const toggleUnreadOnly = useCallback(() => {
    setUnreadOnly((prev) => {
      write('ltm-rss-unread-only', prev ? '0' : '1')
      return !prev
    })
  }, [])
  const [sourceFilter, setSourceFilter] = useState<string[]>(() => {
    try { return JSON.parse(read('ltm-rss-source-filter') ?? '[]') as string[] } catch { return [] }
  })
  const chooseSourceFilter = useCallback((next: string[]) => {
    setSourceFilter(next)
    write('ltm-rss-source-filter', JSON.stringify(next))
  }, [])
  const [groupBy, setGroup] = useState<'sources' | 'themes'>(() => (read('ltm-rss-group-by') === 'themes' ? 'themes' : 'sources'))
  const setGroupBy = useCallback((next: 'sources' | 'themes') => {
    setGroup(next)
    write('ltm-rss-group-by', next)
  }, [])
  const toggleGroupBy = useCallback(() => setGroupBy(groupBy === 'themes' ? 'sources' : 'themes'), [groupBy, setGroupBy])
  return { readableTab, chooseReadableTab, unreadOnly, toggleUnreadOnly, sourceFilter, chooseSourceFilter, groupBy, toggleGroupBy, setGroupBy }
}
