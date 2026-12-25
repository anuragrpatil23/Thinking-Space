import { useSyncExternalStore } from 'react'
import { readNoScienceTogetherBlock, subscribeNoScienceTogetherBlock, type ScienceTogetherBlock, type ScienceTogetherStateBlock } from '@/services/lego_blocks/units/scienceTogetherBlock'

/** What the charts that are read together show now; at rest without them. */
export function useScienceTogetherBlock(together: ScienceTogetherBlock | undefined): ScienceTogetherStateBlock {
  return useSyncExternalStore(together?.subscribe ?? subscribeNoScienceTogetherBlock, together?.read ?? readNoScienceTogetherBlock)
}
