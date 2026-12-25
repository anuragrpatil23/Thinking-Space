import { useSyncExternalStore } from 'react'
import { readTextGrowthBlock, subscribeTextGrowthBlock, type TextGrowthBlock } from '@/services/lego_blocks/units/systemTextSizeBlock'

/** How far text grows with the iPhone's and iPad's own text size, for what the style sheet cannot reach: the words of a chart, the page of a book. 1 at the usual size and on the Mac. */
export function useTextGrowthBlock(): TextGrowthBlock {
  return useSyncExternalStore(subscribeTextGrowthBlock, readTextGrowthBlock)
}
