import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemorizingTimeBlock } from '@/components/lego_blocks/hooks/shared/useMemorizingTimeBlock'
import { useNotebookInkBlock } from '@/components/lego_blocks/hooks/shared/useNotebookInkBlock'
import { useNotebookPenBlock } from '@/components/lego_blocks/hooks/shared/useNotebookPenBlock'
import { useReadingAttentionBlock } from '@/components/lego_blocks/hooks/shared/useReadingAttentionBlock'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { useRuledNotebookFileBlock } from '@/components/lego_blocks/hooks/shared/useRuledNotebookFileBlock'
import { usePageTurnBlock, useRuledNotebookPagesBlock } from '@/components/lego_blocks/hooks/shared/useRuledNotebookPagesBlock'
import ExcalidrawPenPaletteBlock from '@/components/lego_blocks/integrations/ExcalidrawPenPaletteBlock'
import { RuledMeasurePageBlock } from '@/components/lego_blocks/integrations/RuledPageBlock'
import { RuledPageStackBlock } from '@/components/lego_blocks/integrations/RuledPageStackBlock'
import { DocumentFailedBlock, DocumentOpeningBlock } from '@/components/lego_blocks/units/DocumentStateBlock'
import { NotebookContentsBlock } from '@/components/lego_blocks/units/NotebookContentsBlock'
import { NotebookHeaderBlock, type NotebookToolBlock } from '@/components/lego_blocks/units/NotebookHeaderBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { cn } from '@/lib/utils'
import { resolveFrontmatterDatesBlock } from '@/services/lego_blocks/units/frontmatterDatesBlock'
import { splitFrontmatter } from '@/services/lego_blocks/units/frontmatterTextBlock'
import { splitInkFencedBlock } from '@/services/lego_blocks/units/inkFencedBlock'
import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { ruledNotebookContentsBlock, ruledNotebookSideBlock, splitMarkdownIntoBlocksBlock } from '@/services/lego_blocks/units/ruledNotebookPaginationBlock'

interface RuledNotebookDocumentBlockProps {
  path: string
  onClose?: () => void
  className?: string
  topBarHidden?: boolean
}

/** A note as a ruled notebook: pages to turn, to write on, and to memorize from. */
export default function RuledNotebookDocumentBlock({ path, onClose, className, topBarHidden = false }: RuledNotebookDocumentBlockProps) {
  const file = useRuledNotebookFileBlock(path)
  const { content, loading, error, createdSeconds } = file

  // The ruled notebook is a reading surface in its own right — paginated, ink
  // annotations, the thing you actually sit with — and it does NOT render
  // through MarkdownDocumentBlock, so instrumenting that block left this one
  // measuring nothing at all. It is always the foreground pane when mounted
  // (the orchestrator renders it *instead of* the inline document), so
  // `attending` is just "loaded and not broken"; the arbiter settles the rest.
  // ...but the whole surface stays mounted behind `visibility: hidden` when
  // you navigate to another tab, so "mounted" is not "on screen" and the
  // route's own activity has to be part of the predicate too.
  const surfaceVisible = useRouteActivityBlock()
  const readingSurfaceRef = useRef<HTMLElement | null>(null)
  useReadingAttentionBlock(path, surfaceVisible && !loading && error === null, {
    surfaceRef: readingSurfaceRef,
    inputs: { surfaceVisible, loading, errored: error !== null },
  })

  /* The ink at the end of the file is not prose, and never shown as text. */
  const blocks = useMemo(() => (
    content === null ? [] : splitMarkdownIntoBlocksBlock(splitFrontmatter(splitInkFencedBlock(content).body).body)
  ), [content])
  const { pages, paperRef, blocksRef } = useRuledNotebookPagesBlock(blocks)
  const { pageIndex, turning, turn, goTo } = usePageTurnBlock(path, pages.length, surfaceVisible)
  const contents = useMemo(() => ruledNotebookContentsBlock(pages), [pages])
  const [contentsOpen, setContentsOpen] = useState(false)

  const [tool, setTool] = useState<NotebookToolBlock>('off')
  const { pen, palette } = useNotebookPenBlock()
  const inkOf = useNotebookInkBlock({ blocks, pages, strokes: file.strokes, changeStrokes: file.changeStrokes, tool, pen })
  useMemorizingTimeBlock({ path, showing: surfaceVisible, content, change: file.change })

  const title = (path.split('/').pop() ?? path).replace(/\.md$/i, '')

  /* Created date, jotted in the left-hand margin of page 1 — same way a kid would
     write the date at the top-left of their notebook. Prefer YAML frontmatter
     (`created_at`/`created`/…) so iCloud-mirrored ctime collisions don't matter. */
  const createdLabel = useMemo(() => {
    if (content === null) return null
    const { created } = resolveFrontmatterDatesBlock(content, { ctimeSeconds: createdSeconds })
    if (!created) return null
    return created.toLocaleDateString(appLocaleBlock(), { day: '2-digit', month: 'short', year: 'numeric' })
  }, [content, createdSeconds])

  useEffect(() => {
    if (!onClose || !surfaceVisible) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        onClose()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose, surfaceVisible])

  /* While the ruled notebook is on screen, suppress chrome from any
     Excalidraw canvases mounted in background tabs (iPad/mobile-mode Excalidraw
     renders a fixed bottom toolbar that bleeds through when its tab isn't the
     active one). Scoped to a body class so it only affects this view. */
  useEffect(() => {
    document.body.classList.add('ltm-ruled-notebook-active')
    return () => document.body.classList.remove('ltm-ruled-notebook-active')
  }, [])

  if (loading) {
    return <DocumentOpeningBlock label="Opening the notebook" className={cn('h-full', className)} />
  }

  if (error) {
    return (
      <div className={cn('flex h-full items-center justify-center p-6', className)}>
        <DocumentFailedBlock what="This notebook" message={error} />
      </div>
    )
  }

  return (
    <section
      ref={readingSurfaceRef}
      className={cn('ltm-ruled-notebook-shell flex h-full min-h-0 flex-col', className)}
    >
      {!topBarHidden && (
        <NotebookHeaderBlock
          title={title}
          pageIndex={pageIndex}
          pageCount={pages.length}
          tool={tool}
          onTool={setTool}
          contents={{ empty: contents.length === 0, open: contentsOpen, onToggle: () => setContentsOpen((open) => !open) }}
          onClose={onClose}
        />
      )}

      {contentsOpen && contents.length > 0 ? (
        <NotebookContentsBlock items={contents} pageIndex={pageIndex} onGoTo={goTo} onClose={() => setContentsOpen(false)} />
      ) : null}

      <div className="min-h-0 flex-1 overflow-auto px-3 py-4 sm:px-6">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <Button variant="outline" onClick={() => turn('backward')} disabled={pageIndex === 0}>
              <ChevronLeft />
              Previous
            </Button>
            <div className="text-center text-label leading-4 text-muted-foreground">
              {ruledNotebookSideBlock(pageIndex) === 'right' ? 'Right page' : 'Left page'}
            </div>
            <Button variant="outline" onClick={() => turn('forward')} disabled={pageIndex >= pages.length - 1}>
              Next
              <ChevronRight />
            </Button>
          </div>

          <div className="ltm-ruled-notebook-stage">
            {tool === 'pen' ? <ExcalidrawPenPaletteBlock {...palette} /> : null}
            <RuledPageStackBlock pages={pages} pageIndex={pageIndex} turning={turning} title={title} createdLabel={createdLabel} ink={inkOf(pageIndex)} />
          </div>
        </div>
      </div>

      <RuledMeasurePageBlock blocks={blocks} paperRef={paperRef} blocksRef={blocksRef} />
    </section>
  )
}
