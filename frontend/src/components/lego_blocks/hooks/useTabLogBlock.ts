import { useCallback, useMemo } from 'react'
import { useTabLoadedBlock, type TabLoadStatusBlock } from '@/components/lego_blocks/hooks/useTabLoadedBlock'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import type { TabFieldsBlock, TabValuesBlock } from '@/services/lego_blocks/units/tabRecordCodecBlock'
import {
  appendTabLogRowOrch,
  loadTabLogOrch,
  removeTabLogRowOrch,
  updateTabLogRowOrch,
  type TabLogBlock,
  type TabLogRowBlock,
  type TabUnreadableFileBlock,
} from '@/services/orchestrators/tabDataOrch'

export interface UseTabLogBlock<F extends TabFieldsBlock> {
  status: TabLoadStatusBlock
  /** Oldest first, the file's own order. Reverse a copy to show the newest on top. */
  rows: TabLogRowBlock<F>[]
  unreadable: TabUnreadableFileBlock[]
  error: string | null
  /** Adds a row at the end and returns it, or null when it could not be saved (a notice says why). */
  append: (values: Partial<TabValuesBlock<F>>) => Promise<TabLogRowBlock<F> | null>
  /** Shows the change at once, then saves it. True once it is saved; false when it could not be (a notice says why, and it is undone on screen). */
  update: (id: string, patch: Partial<TabValuesBlock<F>>) => Promise<boolean>
  /** Removes the row and shows a notice with Undo. True once it is out, false when it could not be. */
  remove: (id: string) => Promise<boolean>
  reload: () => Promise<void>
}

/**
 * A running log kept as one CSV file in the vault, ready for a screen.
 * `log` comes from `defineTabLog`, written once at the top of the tab's file.
 */
export function useTabLogBlock<F extends TabFieldsBlock>(log: TabLogBlock<F>): UseTabLogBlock<F> {
  const empty = useMemo<TabLogRowBlock<F>[]>(() => [], [])
  const loaded = useTabLoadedBlock(log.tab, empty, async () => {
    const { rows, unreadable } = await loadTabLogOrch(log)
    return { value: rows, unreadable }
  }, log.path, 'log')
  const { setValue, showWhile, reload } = loaded

  const append = useCallback<UseTabLogBlock<F>['append']>(async (values) => {
    try {
      return await appendTabLogRowOrch(log, values)
    } catch (error) {
      showTabErrorNoticeBlock('Could not add', error)
      return null
    }
  }, [log])

  const update = useCallback<UseTabLogBlock<F>['update']>(async (id, patch) => {
    try {
      await showWhile(current => current.map(row => (row.id === id ? { ...row, ...patch } : row)), () => updateTabLogRowOrch(log, id, patch))
      return true
    } catch (error) {
      showTabErrorNoticeBlock('Could not save', error)
      await reload()
      return false
    }
  }, [log, reload, showWhile])

  const remove = useCallback<UseTabLogBlock<F>['remove']>(async (id) => {
    setValue(current => current.filter(row => row.id !== id))
    try {
      const removal = await removeTabLogRowOrch(log, id)
      showTabNoticeBlock({
        text: 'Removed the entry',
        action: {
          label: 'Undo',
          run: async () => {
            try {
              await removal.restore()
            } catch (error) {
              showTabErrorNoticeBlock('Could not put it back', error)
            }
          },
        },
      })
      return true
    } catch (error) {
      showTabErrorNoticeBlock('Could not remove', error)
      await reload()
      return false
    }
  }, [log, reload, setValue])

  return { status: loaded.status, rows: loaded.value, unreadable: loaded.unreadable, error: loaded.error, append, update, remove, reload }
}
