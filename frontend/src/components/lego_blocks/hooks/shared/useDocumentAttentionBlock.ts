// Whether an open text file or drawing is being looked at, and what follows from
// it: the display stays awake, and the time counts as reading. One answer for
// both, so the screen is never held awake for time that is not counted.

import { useCallback, useMemo, useState, type RefObject } from 'react'

import { useReadingAttentionBlock } from '@/components/lego_blocks/hooks/shared/useReadingAttentionBlock'
import type { CanvasSamplersBlock } from '@/components/lego_blocks/units/readingWhereBlock'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { useScreenWakeLockBlock } from '@/components/lego_blocks/hooks/useScreenWakeLockBlock'
import type { DocumentKindBlock } from '@/components/lego_blocks/units/documentKindBlock'
import { parseFrontmatterObject, splitFrontmatter } from '@/services/lego_blocks/units/frontmatterTextBlock'
import { textReadingSourceOrch } from '@/services/orchestrators/readingMarksOrch'

export function useDocumentAttentionBlock({ path, kind, content, loading, errored, active, isEditing, countsAsReading, surfaceRef, scrollRef }: {
  path: string
  kind: DocumentKindBlock
  /** The file as it was read or saved, never the draft. */
  content: string | null
  loading: boolean
  errored: boolean
  active: boolean
  isEditing: boolean
  countsAsReading: boolean
  surfaceRef: RefObject<HTMLDivElement | null>
  scrollRef: RefObject<HTMLDivElement | null>
}) {
  // `active` is the pane chosen within a surface: it stays true for a document in
  // a tab you left, because every tab stays mounted out of sight. So whether the
  // surface itself is seen is asked too. Outside a provider (the sheet at the
  // side, always on top) that is true.
  const surfaceVisible = useRouteActivityBlock()
  // Editing is not reading, and its taps keep the display awake by themselves. A
  // drawing is the exception: it is mostly looked at while it is edited, and a
  // Pencil held above the glass is not a touch.
  const attending = surfaceVisible && active && (!isEditing || kind.isExcalidrawDoc) && !loading && !errored
  const countedPath = countsAsReading && !kind.isLinkedDocument ? path : null
  // Where the time is counted, useReadingAttentionBlock holds the screen
  useScreenWakeLockBlock(attending && countedPath === null)

  // Reading is filed under the document's uuid when it has one, so a rename does
  // not split its history. A change to the properties that is not saved yet must
  // not move a sitting that is under way.
  const documentUuid = useMemo(() => {
    const { frontmatter } = splitFrontmatter(content ?? '')
    if (!frontmatter) return null
    const raw = parseFrontmatterObject(frontmatter).uuid
    return typeof raw === 'string' && raw.trim() ? raw.trim() : null
  }, [content])
  const readingTextSource = useMemo(() => textReadingSourceOrch(path, documentUuid), [documentUuid, path])

  // The canvas gives a way to ask where on it one is looking. It is state, so
  // that a canvas arriving starts the sitting again with places in it.
  const [canvasSamplers, setCanvasSamplers] = useState<CanvasSamplersBlock | null>(null)
  const handleCanvasViewportSampler = useCallback((samplers: CanvasSamplersBlock | null) => setCanvasSamplers(samplers), [])

  useReadingAttentionBlock(countedPath, attending, {
    surfaceRef,
    scrollRef,
    uuid: documentUuid,
    canvasSamplers,
    inputs: { surfaceVisible, active, isEditing, loading, errored },
  })

  return { readingTextSource, handleCanvasViewportSampler }
}
