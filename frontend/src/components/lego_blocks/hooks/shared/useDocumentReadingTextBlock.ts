// The text of an open document as the reading view shows it: without its
// properties, a long one piece by piece, its headings tagged for the outline.

import { useCallback, useEffect, useLayoutEffect, useMemo, useState, type RefObject } from 'react'

import {
  preserveExtraBlankLinesInMarkdown,
  scheduleDeferredWork,
  yieldToNextFrame,
} from '@/components/lego_blocks/units/MarkdownDocumentContentBlock'
import { stripFrontmatter } from '@/services/lego_blocks/units/frontmatterTextBlock'
import {
  buildMarkdownSectionRowsBlock,
  shouldNumberMarkdownHeadingsBlock,
  tagMarkdownHeadingElementsBlock,
} from '@/services/lego_blocks/units/markdownSectionOutlineBlock'
import {
  parseMarkdownTableOfContentsBlock,
  type MarkdownTableOfContentsItemBlock,
} from '@/services/lego_blocks/units/markdownTableOfContentsBlock'
import { markdownPiecesBlock } from '@/services/lego_blocks/units/markdownPiecesBlock'
import { parseNoteCanvasBlock } from '@/services/lego_blocks/units/noteCanvasBlock'

export function useDocumentReadingTextBlock({ path, content, active, returnsToPlace, isProse, isEditing, isHtmlDoc, preserveNewlines, contentScrollRef }: {
  path: string
  content: string | null
  /** On screen. A note kept in the background draws nothing. */
  active: boolean
  /** Asked as the note comes on screen: whether the reader is brought back to a place in it. */
  returnsToPlace: () => boolean
  /** Drawn as Markdown: not a drawing, a page of HTML or code. */
  isProse: boolean
  isEditing: boolean
  isHtmlDoc: boolean
  preserveNewlines: boolean
  contentScrollRef: RefObject<HTMLDivElement | null>
}) {
  const displayContent = useMemo(
    () => {
      if (content === null) return ''
      const stripped = stripFrontmatter(content)
      // A note drawn on in New Note keeps its canvas as a fenced JSON block;
      // the reader shows the prose and never that raw payload.
      return parseNoteCanvasBlock(stripped).bodyWithoutCanvas
    },
    [content],
  )
  const renderedViewMarkdown = useMemo(
    () => (preserveNewlines ? preserveExtraBlankLinesInMarkdown(displayContent) : displayContent),
    [displayContent, preserveNewlines],
  )

  // What fits is drawn with the page, the rest one piece at a time when nothing else is asked for.
  // Only as the note opens: one that is read and then changes keeps all of its text, and so its place.
  // One that Back leads into the middle of is drawn whole at once: its top would be seen first, and jump.
  const pieces = useMemo(() => (isProse ? markdownPiecesBlock(renderedViewMarkdown) : [renderedViewMarkdown]), [isProse, renderedViewMarkdown])
  const [drawn, setDrawn] = useState({ path, pieces: 1 })
  // eslint-disable-next-line react-hooks/exhaustive-deps -- asked once each time it comes on screen, and answered for all of that time
  const wholeAtOnce = useMemo(() => active && returnsToPlace(), [active, path])
  const shown = isEditing || wholeAtOnce ? Infinity : drawn.path === path ? drawn.pieces : 1
  const pendingFullRender = content !== null && shown < pieces.length
  const shownPieces = useMemo(() => pieces.slice(0, shown), [pieces, shown])
  useEffect(() => {
    if (!active) {
      setDrawn((now) => (now.pieces === 1 ? now : { path, pieces: 1 }))
      return
    }
    if (content === null || (drawn.path === path && drawn.pieces === Infinity)) return
    if (!pendingFullRender) {
      setDrawn({ path, pieces: Infinity })
      return
    }
    return scheduleDeferredWork(() => setDrawn({ path, pieces: shown + 1 }))
  }, [active, content, drawn, path, pendingFullRender, shown])

  const viewerTableOfContents = useMemo(
    () => (isHtmlDoc ? [] : parseMarkdownTableOfContentsBlock(displayContent)),
    [displayContent, isHtmlDoc],
  )
  const viewerSectionRows = useMemo(
    () => buildMarkdownSectionRowsBlock(viewerTableOfContents),
    [viewerTableOfContents],
  )
  const numberViewerHeadings = useMemo(
    () => shouldNumberMarkdownHeadingsBlock(viewerSectionRows),
    [viewerSectionRows],
  )
  // After every render, not on a dependency list: the markdown re-renders for
  // reasons of its own (a new renderer, a new text) and may then hand back
  // fresh heading elements.
  useLayoutEffect(() => {
    const root = contentScrollRef.current?.querySelector('[data-markdown-nav-root]')
    if (root) tagMarkdownHeadingElementsBlock(root, viewerSectionRows, numberViewerHeadings)
  })

  const scrollViewToHeading = useCallback(async (heading: MarkdownTableOfContentsItemBlock) => {
    if (pendingFullRender) {
      setDrawn({ path, pieces: Infinity })
      await yieldToNextFrame()
      await yieldToNextFrame()
    }

    const container = contentScrollRef.current
    const headingElements = container
      ? Array.from(container.querySelectorAll<HTMLElement>('[data-markdown-heading-id]'))
      : Array.from(document.querySelectorAll<HTMLElement>('[data-markdown-heading-id]'))
    const target = headingElements.find((element) => element.dataset.markdownHeadingId === heading.id)
    if (!target) return
    // Land the heading ~1/3 down the viewport (near-center, slightly high) to
    // match the mini-nav rail's landing so the two outline panels behave alike.
    if (container) {
      const containerRect = container.getBoundingClientRect()
      const targetRect = target.getBoundingClientRect()
      const offsetTop = targetRect.top - containerRect.top + container.scrollTop
      const max = Math.max(container.scrollHeight - container.clientHeight, 0)
      const top = Math.max(0, Math.min(max, offsetTop - container.clientHeight / 3))
      container.scrollTo({ top, behavior: 'smooth' })
    } else {
      const top = Math.max(0, window.scrollY + target.getBoundingClientRect().top - window.innerHeight / 3)
      window.scrollTo({ top, behavior: 'smooth' })
    }
  }, [contentScrollRef, path, pendingFullRender])

  return { displayContent, renderedViewMarkdown, shownPieces, pendingFullRender, scrollViewToHeading }
}
