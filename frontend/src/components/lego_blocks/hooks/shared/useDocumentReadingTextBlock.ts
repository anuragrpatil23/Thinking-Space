// The text of an open document as the reading view shows it: without its
// properties, a very long one in two steps, its headings tagged for the outline.

import { useCallback, useEffect, useLayoutEffect, useMemo, useState, type RefObject } from 'react'

import {
  DEFERRED_RENDER_CHARS,
  scheduleDeferredWork,
  stripFrontmatter,
  yieldToNextFrame,
} from '@/components/lego_blocks/units/MarkdownDocumentContentBlock'
import {
  buildMarkdownSectionRowsBlock,
  shouldNumberMarkdownHeadingsBlock,
  tagMarkdownHeadingElementsBlock,
} from '@/services/lego_blocks/units/markdownSectionOutlineBlock'
import {
  parseMarkdownTableOfContentsBlock,
  type MarkdownTableOfContentsItemBlock,
} from '@/services/lego_blocks/units/markdownTableOfContentsBlock'
import { parseNoteCanvasBlock } from '@/services/lego_blocks/units/noteCanvasBlock'

export function useDocumentReadingTextBlock({ path, content, isEditing, isExcalidrawDoc, isHtmlDoc, contentScrollRef }: {
  path: string
  content: string | null
  isEditing: boolean
  isExcalidrawDoc: boolean
  isHtmlDoc: boolean
  contentScrollRef: RefObject<HTMLDivElement | null>
}) {
  const [viewMarkdown, setViewMarkdown] = useState('')
  const [pendingFullRender, setPendingFullRender] = useState(false)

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
      setViewMarkdown(displayContent)
      setPendingFullRender(false)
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
  }, [contentScrollRef, displayContent, pendingFullRender])

  useEffect(() => {
    if (content === null || isEditing || isExcalidrawDoc || isHtmlDoc) {
      setPendingFullRender(false)
      setViewMarkdown(displayContent)
      return
    }

    if (displayContent.length <= DEFERRED_RENDER_CHARS) {
      setPendingFullRender(false)
      setViewMarkdown(displayContent)
      return
    }

    let cancelled = false
    setViewMarkdown(displayContent.slice(0, DEFERRED_RENDER_CHARS))
    setPendingFullRender(true)
    const cancelDeferred = scheduleDeferredWork(() => {
      if (cancelled) return
      setViewMarkdown(displayContent)
      setPendingFullRender(false)
    })

    return () => {
      cancelled = true
      cancelDeferred()
    }
  }, [content, displayContent, isEditing, isExcalidrawDoc, isHtmlDoc, path])

  return { displayContent, viewMarkdown, pendingFullRender, scrollViewToHeading }
}
