import { Suspense, lazy, type ComponentProps } from 'react'
import { DocumentOpeningBlock } from '@/components/lego_blocks/units/DocumentStateBlock'

// Code-split boundary: MarkdownDocumentBlock pulls the markdown/katex pipeline,
// and behind boundaries of its own CodeMirror, pdfjs and Excalidraw. Loading it
// on demand keeps all of them out of the startup bundle.
const MarkdownDocumentInnerBlock = lazy(() => import('./MarkdownDocumentBlock'))

export type { MarkdownViewerMode } from './MarkdownDocumentBlock'

type MarkdownDocumentLazyBlockProps = ComponentProps<typeof MarkdownDocumentInnerBlock>

export default function MarkdownDocumentLazyBlock(props: MarkdownDocumentLazyBlockProps) {
  return (
    <Suspense fallback={<DocumentOpeningBlock className={props.className} />}>
      <MarkdownDocumentInnerBlock {...props} />
    </Suspense>
  )
}
