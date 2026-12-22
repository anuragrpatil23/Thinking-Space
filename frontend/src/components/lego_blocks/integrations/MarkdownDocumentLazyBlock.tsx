import { Suspense, lazy, type ComponentProps } from 'react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'

// Code-split boundary: MarkdownDocumentBlock pulls the markdown/katex pipeline,
// and behind boundaries of its own CodeMirror, pdfjs and Excalidraw. Loading it
// on demand keeps all of them out of the startup bundle.
const MarkdownDocumentInnerBlock = lazy(() => import('./MarkdownDocumentBlock'))

export type { MarkdownViewerMode } from './MarkdownDocumentBlock'

type MarkdownDocumentLazyBlockProps = ComponentProps<typeof MarkdownDocumentInnerBlock>

function MarkdownDocumentLoadingFallback({ className }: { className?: string }) {
  return (
    <div className={`flex items-center justify-center bg-background ${className ?? ''}`}>
      <APP_ICONS.loading className="h-5 w-5 animate-spin text-muted-foreground" />
    </div>
  )
}

export default function MarkdownDocumentLazyBlock(props: MarkdownDocumentLazyBlockProps) {
  return (
    <Suspense fallback={<MarkdownDocumentLoadingFallback className={props.className} />}>
      <MarkdownDocumentInnerBlock {...props} />
    </Suspense>
  )
}
