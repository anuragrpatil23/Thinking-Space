import { type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import MarkdownRenderedBodyBlock from '@/components/lego_blocks/units/MarkdownRenderedBodyBlock'
import { Workflow } from 'lucide-react'
import ReadingTextMarksBlock from '@/components/lego_blocks/integrations/ReadingTextMarksBlock'
import MarkdownMindmapPanelBlock from '@/components/lego_blocks/integrations/MarkdownMindmapPanelBlock'
import DocumentAiReadSlotBlock from '@/components/lego_blocks/units/DocumentAiReadSlotBlock'
import MarkdownSectionContentsBlock from '@/components/lego_blocks/integrations/MarkdownSectionContentsBlock'
import { cn } from '@/lib/utils'
import { thinkingSpaceMarkdownUrlTransformBlock } from '@/services/lego_blocks/integrations/markdownUrlTransformBlock'
import { DOCUMENT_FONT_STACKS_BLOCK } from '@/services/lego_blocks/integrations/markdownEditorSettingsBlock'
import { type MarkdownTableOfContentsItemBlock } from '@/services/lego_blocks/units/markdownTableOfContentsBlock'
import { type ReadingMarkSourceBlock } from '@/services/lego_blocks/units/readingMarkBlock'
import type { Components, Options } from 'react-markdown'
import type { MarkdownEditorSettingsBlock } from '@/services/lego_blocks/integrations/markdownEditorSettingsBlock'

/** A markdown document being read: the rendered view and its panels. Moved out of MarkdownDocumentBlock.tsx unchanged (2026-12-18). */
export default function MarkdownDocumentViewPaneBlock({
  clearLongPressTimer,
  contentScrollRef,
  countsAsReading,
  displayContent,
  handleViewPointerDown,
  handleViewPointerMove,
  headerHeight,
  hideTopBarInView,
  isHeaderHidden,
  isIosPhone,
  phoneStripFolded = false,
  isLinkedDocument,
  markdownComponents,
  markdownRehypePlugins,
  markdownRemarkPlugins,
  path,
  pendingFullRender,
  readingTextRef,
  readingTextSource,
  renderedViewMarkdown,
  scrollViewToHeading,
  setReadingTextElement,
  setViewMindmapPanelOpen,
  shouldRelaxWhitespacePreservation,
  supportsMindmap,
  viewMindmapPanelOpen,
  viewerStripRef,
  editorSettings,
}: {
  editorSettings: MarkdownEditorSettingsBlock
  clearLongPressTimer: () => void
  contentScrollRef: MutableRefObject<HTMLDivElement | null>
  countsAsReading: boolean
  displayContent: string
  handleViewPointerDown: (event: React.PointerEvent<HTMLElement>) => void
  handleViewPointerMove: (event: React.PointerEvent<HTMLElement>) => void
  headerHeight: number
  hideTopBarInView: boolean
  isHeaderHidden: boolean
  isIosPhone: boolean
  /** iPhone: the strip waits behind the header's Contents button. */
  phoneStripFolded?: boolean
  isLinkedDocument: boolean
  markdownComponents: Components
  markdownRehypePlugins: NonNullable<Options["rehypePlugins"]>
  markdownRemarkPlugins: NonNullable<Options["remarkPlugins"]>
  path: string
  pendingFullRender: boolean
  readingTextRef: MutableRefObject<HTMLElement | null>
  readingTextSource: ReadingMarkSourceBlock
  renderedViewMarkdown: string
  scrollViewToHeading: (heading: MarkdownTableOfContentsItemBlock) => Promise<void>
  setReadingTextElement: (element: HTMLElement | null) => void
  setViewMindmapPanelOpen: Dispatch<SetStateAction<boolean>>
  shouldRelaxWhitespacePreservation: boolean
  supportsMindmap: boolean
  viewMindmapPanelOpen: boolean
  viewerStripRef: MutableRefObject<HTMLDivElement | null>
}) {
  return (
    <>
    <div>
      <div
        // The PDF reader's controls row, left-aligned (centred read as
        // lost on a wide pane with one or two buttons), under the title on a
        // card-white strip with a rule. Reading never slides the title
        // away; when the header is hidden from the nav toggle the strip
        // becomes the floating pill in place — the
        // strip's surface and rule fade out, the controls take on the
        // pill's, and the contents hang under it as a sheet of their own.
        ref={viewerStripRef}
        className={cn(
          'sticky z-30 flex border-b px-2 py-2 [container-type:inline-size]',
          'transition-[transform,background-color,border-color] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]',
          '[&>div]:pointer-events-auto [&>div]:rounded-full [&>div]:border [&>div]:px-1.5 [&>div]:py-1',
          '[&>div]:transition-[background-color,border-color,box-shadow] [&>div]:duration-300 [&>div]:ease-[cubic-bezier(0.32,0.72,0,1)]',
          // iPhone: the strip is one row of 44pt controls (and 44pt rows in the contents under it), no padding around them.
          isIosPhone && 'py-0 [&>div]:py-0 [&_button]:min-h-11',
          phoneStripFolded && 'hidden',
          hideTopBarInView || isHeaderHidden
            ? 'pointer-events-none border-transparent bg-transparent [&>div]:border-border/60 [&>div]:bg-glass/95 [&>div]:shadow-float [&>div]:backdrop-blur-xl'
            : 'border-border/50 bg-card [&>div]:border-transparent [&>div]:bg-transparent [&>div]:shadow-none',
        )}
        style={{
          top: headerHeight,
          transform: isHeaderHidden ? `translateY(-${headerHeight}px)` : undefined,
        }}
      >
        <div className="flex min-w-0 items-center gap-0.5 [&>button]:rounded-full [&>div>button]:rounded-full">
          {/* Mindmap first: the Contents button grows and shrinks with the
              section being read, and would push anything after it around. */}
          {supportsMindmap && (
            <button
              type="button"
              onClick={() => setViewMindmapPanelOpen(prev => !prev)}
              className={cn(
                'ltm-touch-reach inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground',
                viewMindmapPanelOpen && 'bg-muted text-foreground',
              )}
              title={viewMindmapPanelOpen ? 'Hide mindmap preview' : 'Show mindmap preview'}
            >
              <Workflow className="h-3.5 w-3.5" />
              Mindmap
            </button>
          )}
          <MarkdownSectionContentsBlock
            content={displayContent}
            container={contentScrollRef.current}
            stripRef={viewerStripRef}
            floating={hideTopBarInView || isHeaderHidden}
            onSelectHeading={scrollViewToHeading}
          />
        </div>
      </div>
      <MarkdownMindmapPanelBlock
        inputPath={path}
        content={displayContent}
        open={supportsMindmap && viewMindmapPanelOpen}
      />
      {/* What an AI read in this document, when an extension has a reading for it */}
      <DocumentAiReadSlotBlock path={path} className={cn(isIosPhone ? 'px-5 pt-4' : 'px-8 pt-6')} />

      <div
        className={cn('space-y-2', isIosPhone ? 'px-5 pb-5 pt-1 [&_h1:first-child]:mt-3' : 'px-8 py-7')}
        onPointerDown={handleViewPointerDown}
        onPointerMove={handleViewPointerMove}
        onPointerUp={clearLongPressTimer}
        onPointerCancel={clearLongPressTimer}
        onPointerLeave={clearLongPressTimer}
      >
        {pendingFullRender && (
          <div className="rounded-lg border border-border/50 bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
            Rendering full document...
          </div>
        )}
        <div
          ref={setReadingTextElement}
          className={cn(
            'prose',
            editorSettings.preserveSpacesInViewMode && !shouldRelaxWhitespacePreservation && 'ltm-markdown-preserve-spaces',
            editorSettings.preserveNewlinesInViewMode && !shouldRelaxWhitespacePreservation && 'ltm-markdown-preserve-newlines',
          )}
          style={{
            fontFamily: DOCUMENT_FONT_STACKS_BLOCK[editorSettings.documentFontFamily],
            fontSize: `${editorSettings.documentFontSizePx}px`,
          }}
          data-markdown-nav-root
        >
          <MarkdownRenderedBodyBlock
            remarkPlugins={markdownRemarkPlugins}
            rehypePlugins={markdownRehypePlugins as any}
            components={markdownComponents}
            urlTransform={thinkingSpaceMarkdownUrlTransformBlock}
          >
            {renderedViewMarkdown}
          </MarkdownRenderedBodyBlock>
        </div>
        {/* Highlights on what is being read. Only for a document that
            counts as reading (not a preview or a tile) and lives in
            the vault. Nothing is written into the note itself. */}
        {countsAsReading && !isLinkedDocument && !pendingFullRender && (
          <ReadingTextMarksBlock
            containerRef={readingTextRef}
            source={readingTextSource}
            contentKey={renderedViewMarkdown}
          />
        )}
      </div>
    </div>
    </>
  )
}
