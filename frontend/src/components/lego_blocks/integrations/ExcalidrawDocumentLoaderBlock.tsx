import { Suspense, type ComponentPropsWithoutRef } from 'react'
import { preloadableLazyBlock } from '@/components/lego_blocks/units/preloadableLazyBlock'

// The Excalidraw document, loaded only when a drawing is opened. Moved out of
// MarkdownDocumentBlock.tsx unchanged (2026-12-18), so the view and the full-screen editor share it.
export const ExcalidrawDocumentLazyBlock = preloadableLazyBlock(() => import('@/components/lego_blocks/integrations/ExcalidrawDocumentBlock'))

/* An empty box of the same size until the code is here; the canvas then shows its
   own loading line, so the two loads do not flash the same words twice. */
export function ExcalidrawDocumentBlock(props: ComponentPropsWithoutRef<typeof ExcalidrawDocumentLazyBlock>) {
  return (
    <Suspense fallback={<div className={props.className} />}>
      <ExcalidrawDocumentLazyBlock {...props} />
    </Suspense>
  )
}
