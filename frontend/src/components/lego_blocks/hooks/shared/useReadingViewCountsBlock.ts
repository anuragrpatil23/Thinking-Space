import { useCallback } from 'react'
import { useIndexReadingBlock } from '@/components/lego_blocks/hooks/shared/useIndexReadingBlock'
import type { ReadingViewFoundBlock } from '@/components/lego_blocks/units/readingViewsFoundBlock'

type Counts = ReadonlyMap<string, number | null>
const NONE: Counts = new Map()

/** How much each found view of Reading holds, by id: null for one that could not tell. Null until it is known. */
export function useReadingViewCountsBlock(views: readonly ReadingViewFoundBlock[]): Counts | null {
  return useIndexReadingBlock(useCallback(async (): Promise<Counts> => new Map(await Promise.all(views.map(async (view): Promise<[string, number | null]> => [
    view.id,
    await view.count().catch((error: unknown) => { console.warn(`[reading] ${view.label} could not be counted:`, error); return null }),
  ]))), [views]), NONE)
}
