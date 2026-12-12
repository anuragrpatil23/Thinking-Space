import { Suspense, forwardRef, type ComponentPropsWithoutRef } from 'react'
import { preloadableLazyBlock } from '@/components/lego_blocks/units/preloadableLazyBlock'
import type { MarkdownRichEditorBlockHandle } from './MarkdownRichEditorBlock'

// Code-split boundary: MarkdownRichEditorBlock pulls CodeMirror; loading it on
// demand keeps that vendor out of the startup bundle.
const MarkdownRichEditorInnerBlock = preloadableLazyBlock(() => import('./MarkdownRichEditorBlock'))

/** Load the editor now, so switching to it later shows no empty frame and the
 *  caret lands in the tap that asked for it. */
export const preloadMarkdownRichEditorBlock = MarkdownRichEditorInnerBlock.preload

export type { MarkdownRichEditorBlockHandle } from './MarkdownRichEditorBlock'

type MarkdownRichEditorLazyBlockProps = ComponentPropsWithoutRef<typeof MarkdownRichEditorInnerBlock>

const MarkdownRichEditorLazyBlock = forwardRef<MarkdownRichEditorBlockHandle, MarkdownRichEditorLazyBlockProps>(
  function MarkdownRichEditorLazyBlock(props, ref) {
    return (
      <Suspense fallback={<div className={props.className} />}>
        <MarkdownRichEditorInnerBlock {...props} ref={ref} />
      </Suspense>
    )
  },
)

export default MarkdownRichEditorLazyBlock
