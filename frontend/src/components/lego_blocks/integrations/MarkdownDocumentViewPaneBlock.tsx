import { type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import { createPortal } from 'react-dom'
import MarkdownRenderedBodyBlock from '@/components/lego_blocks/units/MarkdownRenderedBodyBlock'
import { Workflow } from 'lucide-react'
import ReadingTextMarksBlock from '@/components/lego_blocks/integrations/ReadingTextMarksBlock'
import MarkdownMindmapPanelBlock from '@/components/lego_blocks/integrations/MarkdownMindmapPanelLazyBlock'
import DocumentAiReadSlotBlock from '@/components/lego_blocks/units/DocumentAiReadSlotBlock'
import MarkdownSectionContentsBlock from '@/components/lego_blocks/integrations/MarkdownSectionContentsBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { cn } from '@/lib/utils'
import { thinkingSpaceMarkdownUrlTransformBlock } from '@/services/lego_blocks/integrations/markdownUrlTransformBlock'
import { DOCUMENT_FONT_STACKS_BLOCK } from '@/services/lego_blocks/integrations/markdownEditorSettingsBlock'
import { type MarkdownTableOfContentsItemBlock } from '@/services/lego_blocks/units/markdownTableOfContentsBlock'
import { type ReadingMarkSourceBlock } from '@/services/lego_blocks/units/readingMarkBlock'
import type { Components, Options } from 'react-markdown'
import type { MarkdownEditorSettingsBlock } from '@/services/lego_blocks/integrations/markdownEditorSettingsBlock'

/** Around the text. On the phone its end stands clear of the dock; on both there is a finger's room under the last line, to write on there. */
const PHONE_ROOM = 'px-5 pt-1 pb-[calc(var(--ltm-safe-bottom,0px)+8.5rem)] [&_h1:first-child]:mt-3'
const ROOM = 'px-8 py-7 [html[data-ltm-ios]_&]:pb-16'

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
  readingToolsHost,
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
  shownPieces,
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
  /** The place in the header's row for Contents and Mindmap. */
  readingToolsHost: HTMLElement | null
  isLinkedDocument: boolean
  markdownComponents: Components
  markdownRehypePlugins: NonNullable<Options["rehypePlugins"]>
  markdownRemarkPlugins: NonNullable<Options["remarkPlugins"]>
  path: string
  pendingFullRender: boolean
  readingTextRef: MutableRefObject<HTMLElement | null>
  readingTextSource: ReadingMarkSourceBlock
  renderedViewMarkdown: string
  /** The text as far as it is drawn, each piece parsed for itself. */
  shownPieces: string[]
  scrollViewToHeading: (heading: MarkdownTableOfContentsItemBlock) => Promise<void>
  setReadingTextElement: (element: HTMLElement | null) => void
  setViewMindmapPanelOpen: Dispatch<SetStateAction<boolean>>
  shouldRelaxWhitespacePreservation: boolean
  supportsMindmap: boolean
  viewMindmapPanelOpen: boolean
  viewerStripRef: MutableRefObject<HTMLDivElement | null>
}) {
  // The phone's header has Contents, and Mindmap in its menu; nothing floats there.
  const showPill = (hideTopBarInView || isHeaderHidden) && !isIosPhone
  const mindmapButton = supportsMindmap && (
    <IconButtonBlock size="sm" side="bottom" icon={Workflow} label={viewMindmapPanelOpen ? 'Hide mindmap' : 'Show mindmap'} on={viewMindmapPanelOpen} onClick={() => setViewMindmapPanelOpen(prev => !prev)} />
  )
  return (
    <>
    <div>
      <div
        // Contents and Mindmap stand in the header's row. This strip takes no
        // room: the contents hang off it, and while the header is away it
        // holds the two as a floating pill, which its contents then hang off (`relative`). Only with the top bar hidden for
        // good does the pill keep its own room, so it never covers the title.
        ref={viewerStripRef}
        className={cn(
          'pointer-events-none sticky z-30 flex items-start px-2 [container-type:inline-size]',
          'transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] [&>div]:pointer-events-auto',
          hideTopBarInView && !isIosPhone ? 'py-2' : 'h-0',
          // iPhone: 44pt rows in the contents.
          isIosPhone && '[&_button]:min-h-11',
        )}
        style={{
          top: headerHeight,
          transform: isHeaderHidden ? `translateY(-${headerHeight}px)` : undefined,
        }}
      >
        <div className={cn('flex min-w-0 items-center gap-1', showPill && 'relative rounded-press border border-border/60 bg-glass px-1.5 py-1 shadow-float', showPill && !hideTopBarInView && 'mt-2')}>
          <MarkdownSectionContentsBlock
            content={displayContent}
            container={contentScrollRef.current}
            stripRef={viewerStripRef}
            floating={showPill}
            buttonHost={readingToolsHost}
            inline={showPill}
            onSelectHeading={scrollViewToHeading}
          />
          {showPill && mindmapButton}
          {!isIosPhone && readingToolsHost && createPortal(mindmapButton, readingToolsHost)}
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
        className={cn('space-y-2', isIosPhone ? PHONE_ROOM : ROOM)}
        onPointerDown={handleViewPointerDown}
        onPointerMove={handleViewPointerMove}
        onPointerUp={clearLongPressTimer}
        onPointerCancel={clearLongPressTimer}
        onPointerLeave={clearLongPressTimer}
      >
        <div
          ref={setReadingTextElement}
          className={cn(
            'prose',
            editorSettings.preserveSpacesInViewMode && !shouldRelaxWhitespacePreservation && 'ltm-markdown-preserve-spaces',
            editorSettings.preserveNewlinesInViewMode && !shouldRelaxWhitespacePreservation && 'ltm-markdown-preserve-newlines',
          )}
          style={{
            fontFamily: DOCUMENT_FONT_STACKS_BLOCK[editorSettings.documentFontFamily],
            fontSize: `calc(${editorSettings.documentFontSizePx}px * var(--grow-read, 1))`,
          }}
          data-markdown-nav-root
        >
          {shownPieces.map((piece, index) => (
            <MarkdownRenderedBodyBlock
              key={index}
              remarkPlugins={markdownRemarkPlugins}
              rehypePlugins={markdownRehypePlugins as any}
              components={markdownComponents}
              urlTransform={thinkingSpaceMarkdownUrlTransformBlock}
            >
              {piece}
            </MarkdownRenderedBodyBlock>
          ))}
        </div>
        {/* Under the text, where the rest comes: over it, the text would jump up when it is done. */}
        {pendingFullRender && (
          <StateLineBlock kind="waiting" inline>Laying out the rest of the note</StateLineBlock>
        )}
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
