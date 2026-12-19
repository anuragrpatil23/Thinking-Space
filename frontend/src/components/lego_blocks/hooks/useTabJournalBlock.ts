import { useCallback, useMemo } from 'react'
import { useTabLoadedBlock, type TabLoadStatusBlock } from '@/components/lego_blocks/hooks/useTabLoadedBlock'
import { showTabErrorNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import {
  appendTabJournalEntryOrch,
  loadTabJournalOrch,
  type TabJournalBlock,
  type TabJournalEntryBlock,
  type TabUnreadableFileBlock,
} from '@/services/orchestrators/tabDataOrch'

export interface UseTabJournalBlock {
  status: TabLoadStatusBlock
  /** Oldest first, the file's own order. Reverse a copy to show the newest on top. */
  entries: TabJournalEntryBlock[]
  unreadable: TabUnreadableFileBlock[]
  error: string | null
  /** Adds an entry dated today (or `day`). Returns whether it was saved (a notice says why not). */
  append: (text: string, day?: string) => Promise<boolean>
  reload: () => Promise<void>
}

/**
 * Dated entries that are only ever added to: what was planned, judged or
 * noticed, as it was thought at the time. There is no edit and no remove; a
 * change of mind is a new entry. `journal` comes from `defineTabJournalOrch`
 * (or `tabThingJournalOrch` for one thing's journal; memoise that one).
 */
export function useTabJournalBlock(journal: TabJournalBlock): UseTabJournalBlock {
  const empty = useMemo<TabJournalEntryBlock[]>(() => [], [])
  const loaded = useTabLoadedBlock(journal.tab, empty, async () => {
    const { entries, unreadable } = await loadTabJournalOrch(journal)
    return { value: entries, unreadable }
  }, journal.path, 'journal')

  const append = useCallback(async (text: string, day?: string) => {
    try {
      await appendTabJournalEntryOrch(journal, { text, day })
      return true
    } catch (error) {
      showTabErrorNoticeBlock('Could not add', error)
      return false
    }
  }, [journal])

  return { status: loaded.status, entries: loaded.value, unreadable: loaded.unreadable, error: loaded.error, append, reload: loaded.reload }
}
