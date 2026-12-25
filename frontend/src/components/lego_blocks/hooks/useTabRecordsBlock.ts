import { useCallback, useMemo, useRef, useState } from 'react'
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
  /** Shows the change at once, then saves it; one that fails stays on screen, is said in a notice with Try again, and goes along with the next change to the item. True once it is saved, false when it is not yet. */
  update: (id: string, patch: TabRecordPatchBlock<F>) => Promise<boolean>
  /** Removes the item and shows a notice with Undo. True once it is out, false when it could not be. */
  remove: (id: string) => Promise<boolean>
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
  const { setValue, showWhile, reload } = loaded
  // Changes whose save failed, by item: shown over what the vault says until they are in it.
  const [unsaved, setUnsaved] = useState<ReadonlyMap<string, TabRecordPatchBlock<F>>>(() => new Map())
  const unsavedRef = useRef(unsaved)
  const noteUnsaved = useCallback((id: string, patch: TabRecordPatchBlock<F> | null) => {
    const next = new Map(unsavedRef.current)
    if (patch) next.set(id, patch)
    else next.delete(id)
    unsavedRef.current = next
    setUnsaved(next)
  }, [])
  /** Which change set each field last: one that failed, and is told of it late, is not kept over what was written after it. */
  const setBy = useRef(new Map<string, number>())
  const changes = useRef(0)
  const records = useMemo(() => (unsaved.size === 0 ? loaded.value
    : loaded.value.map(record => (unsaved.has(record.id) ? { ...record, ...unsaved.get(record.id) } : record))), [loaded.value, unsaved])

  const add = useCallback<UseTabRecordsBlock<F>['add']>(async (values) => {
    try {
      return await addTabRecordOrch(collection, values)
    } catch (error) {
      showTabErrorNoticeBlock('Could not add', error)
      return null
    }
  }, [collection])

  const update = useCallback<UseTabRecordsBlock<F>['update']>(async (id, patch) => {
    const all = { ...unsavedRef.current.get(id), ...patch }
    changes.current += 1
    const mine = changes.current
    for (const name of Object.keys(patch)) setBy.current.set(`${id} ${name}`, mine)
    if (unsavedRef.current.has(id)) noteUnsaved(id, all)
    try {
      await showWhile(
        current => current.map(record => (record.id === id ? { ...record, ...patch } : record)),
        () => updateTabRecordOrch(collection, id, all),
      )
      // Only when nothing was added to it while this was on its way.
      const waiting = unsavedRef.current.get(id)
      if (waiting && Object.entries(waiting).every(([name, value]) => (all as Record<string, unknown>)[name] === value)) noteUnsaved(id, null)
      return true
    } catch (error) {
      const still = Object.entries(all).filter(([name]) => (setBy.current.get(`${id} ${name}`) ?? 0) <= mine)
      noteUnsaved(id, { ...Object.fromEntries(still) as TabRecordPatchBlock<F>, ...unsavedRef.current.get(id) })
      showTabNoticeBlock({
        text: `Not saved yet: ${error instanceof Error ? error.message : String(error)}`,
        tone: 'bad',
        durationMs: 15000,
        action: { label: 'Try again', run: () => updateRef.current(id, {}) },
      })
      return false
    }
  }, [collection, noteUnsaved, showWhile])
  const updateRef = useRef(update)
  updateRef.current = update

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
      return true
    } catch (error) {
      showTabErrorNoticeBlock('Could not remove', error)
      await reload()
      return false
    }
  }, [collection, reload, setValue])

  return { status: loaded.status, records, unreadable: loaded.unreadable, error: loaded.error, add, update, remove, reload }
}
