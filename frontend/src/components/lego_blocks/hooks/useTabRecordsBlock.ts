import { useCallback, useMemo } from 'react'
import { useTabLoadedBlock, type TabLoadStatusBlock } from '@/components/lego_blocks/hooks/useTabLoadedBlock'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import type { TabFieldsBlock, TabRecordBlock, TabValuesBlock } from '@/services/lego_blocks/units/tabRecordCodecBlock'
import {
  addTabRecordOrch,
  loadTabRecordsOrch,
  removeTabRecordOrch,
  updateTabRecordOrch,
  type TabCollectionBlock,
  type TabRecordPatchBlock,
  type TabUnreadableFileBlock,
} from '@/services/orchestrators/tabDataOrch'

export interface UseTabRecordsBlock<F extends TabFieldsBlock> {
  status: TabLoadStatusBlock
  /** Newest change first. Sort or filter a copy for display. */
  records: TabRecordBlock<F>[]
  unreadable: TabUnreadableFileBlock[]
  error: string | null
  /** Adds an item and returns it, or null when it could not be saved (a notice says why). */
  add: (values: Partial<TabValuesBlock<F>> & { title: string; body?: string }) => Promise<TabRecordBlock<F> | null>
  /** Shows the change at once, then saves it; a failed save is undone on screen and said in a notice. */
  update: (id: string, patch: TabRecordPatchBlock<F>) => Promise<void>
  /** Removes the item and shows a notice with Undo. */
  remove: (id: string) => Promise<void>
  reload: () => Promise<void>
}

/**
 * A collection of items kept as notes in the vault, ready for a screen.
 * `collection` comes from `defineTabCollection`, written once at the top of the
 * tab's file (not inside the component).
 */
export function useTabRecordsBlock<F extends TabFieldsBlock>(collection: TabCollectionBlock<F>): UseTabRecordsBlock<F> {
  const empty = useMemo<TabRecordBlock<F>[]>(() => [], [])
  const loaded = useTabLoadedBlock(collection.tab, empty, async () => {
    const { records, unreadable } = await loadTabRecordsOrch(collection)
    return { value: records, unreadable }
  }, collection.folder, 'records')
  const { setValue, reload } = loaded

  const add = useCallback<UseTabRecordsBlock<F>['add']>(async (values) => {
    try {
      return await addTabRecordOrch(collection, values)
    } catch (error) {
      showTabErrorNoticeBlock('Could not add', error)
      return null
    }
  }, [collection])

  const update = useCallback<UseTabRecordsBlock<F>['update']>(async (id, patch) => {
    setValue(current => current.map(record => (record.id === id ? { ...record, ...patch } : record)))
    try {
      await updateTabRecordOrch(collection, id, patch)
    } catch (error) {
      showTabErrorNoticeBlock('Could not save', error)
      await reload()
    }
  }, [collection, reload, setValue])

  const remove = useCallback<UseTabRecordsBlock<F>['remove']>(async (id) => {
    let title = 'Item'
    setValue((current) => {
      title = current.find(record => record.id === id)?.title ?? title
      return current.filter(record => record.id !== id)
    })
    try {
      const removal = await removeTabRecordOrch(collection, id)
      showTabNoticeBlock({
        text: `Removed “${title}”`,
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
    } catch (error) {
      showTabErrorNoticeBlock('Could not remove', error)
      await reload()
    }
  }, [collection, reload, setValue])

  return { status: loaded.status, records: loaded.value, unreadable: loaded.unreadable, error: loaded.error, add, update, remove, reload }
}
