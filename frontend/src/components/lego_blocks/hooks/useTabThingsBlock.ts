import { useCallback, useMemo } from 'react'
import { useTabRecordsBlock, type UseTabRecordsBlock } from '@/components/lego_blocks/hooks/useTabRecordsBlock'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import type { TabFieldsBlock, TabRecordBlock } from '@/services/lego_blocks/units/tabRecordCodecBlock'
import { setTabThingAsideOrch, type TabCollectionBlock } from '@/services/orchestrators/tabDataOrch'

export interface UseTabThingsBlock<F extends TabFieldsBlock> extends Omit<UseTabRecordsBlock<F>, 'records' | 'remove'> {
  /** The things in use, by name. */
  things: TabRecordBlock<F>[]
  /** The things set aside: kept with all their files, out of the way. */
  aside: TabRecordBlock<F>[]
  /** Set a thing aside (shows a notice with Undo) or bring it back. Nothing is deleted. */
  setAside: (id: string, aside: boolean) => Promise<void>
}

/**
 * Things that each own a folder of files, ready for a screen. Like
 * useTabRecordsBlock, except a thing is never removed: it is set aside, with
 * everything gathered about it left in place. `things` comes from
 * `defineTabThingsOrch`.
 */
export function useTabThingsBlock<F extends TabFieldsBlock>(collection: TabCollectionBlock<F>): UseTabThingsBlock<F> {
  const { records, remove: _never, reload, ...rest } = useTabRecordsBlock(collection)
  const things = useMemo(() => records.filter(record => !record.setAside), [records])
  const aside = useMemo(() => records.filter(record => record.setAside), [records])

  const setAside = useCallback(async (id: string, next: boolean) => {
    const title = records.find(record => record.id === id)?.title ?? 'Item'
    try {
      await setTabThingAsideOrch(collection, id, next)
      if (next) {
        showTabNoticeBlock({
          text: `Set “${title}” aside`,
          action: { label: 'Undo', run: async () => { await setTabThingAsideOrch(collection, id, false).catch(error => showTabErrorNoticeBlock('Could not bring it back', error)) } },
        })
      }
    } catch (error) {
      showTabErrorNoticeBlock('Could not change it', error)
      await reload()
    }
  }, [collection, records, reload])

  return { ...rest, reload, things, aside, setAside }
}
