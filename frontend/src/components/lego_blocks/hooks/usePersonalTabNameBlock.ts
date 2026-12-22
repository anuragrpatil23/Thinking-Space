import { useSyncExternalStore } from 'react'
import { personalTabNameBlock, subscribePersonalTabNamesBlock } from '@/services/lego_blocks/units/personalTabNamesBlock'

/** What a tab is called now: the name the person gave it in Settings, or `own` when they gave none. */
export function usePersonalTabNameBlock(id: string, own: string): string {
  return useSyncExternalStore(subscribePersonalTabNamesBlock, () => personalTabNameBlock(id).label) || own
}
