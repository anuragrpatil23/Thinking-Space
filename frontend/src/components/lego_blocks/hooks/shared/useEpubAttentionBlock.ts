import type { RefObject } from 'react'
import { useReadingAttentionBlock } from '@/components/lego_blocks/hooks/shared/useReadingAttentionBlock'

/** Reading attention on a book, measured as the PDF and markdown readers
    measure it. Position is the fraction through the book, the only place a
    reflowing book has. */
export function useEpubAttentionBlock({ path, surfaceRef, getFraction, surfaceVisible, active, loading, errored }: {
  /** Null for a book that is not measured. */
  path: string | null
  surfaceRef: RefObject<HTMLElement | null>
  getFraction: () => number
  surfaceVisible: boolean
  active: boolean
  loading: boolean
  errored: boolean
}): void {
  useReadingAttentionBlock(path, surfaceVisible && active && !loading && !errored, {
    surfaceRef,
    positionSampler: getFraction,
    inputs: { surfaceVisible, active, loading, errored },
  })
}
