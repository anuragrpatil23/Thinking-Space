import { useCallback, useMemo } from 'react'
import type { RuledNotebookFileBlock } from '@/components/lego_blocks/hooks/shared/useRuledNotebookFileBlock'
import type { InkOverlayMode, InkStrokeDraft } from '@/components/lego_blocks/integrations/InkOverlayBlock'
import type { ExcalidrawPenDefaultsBlock } from '@/services/lego_blocks/units/excalidrawPenDefaultsBlock'
import { buildAnchorForBlockIndex, resolveInkAnchorsBlock } from '@/services/lego_blocks/units/inkAnchorBlock'
import { createInkStrokeIdBlock, inkColorWithOpacityBlock, type InkStroke } from '@/services/lego_blocks/units/inkStrokeBlock'
import type { RuledNotebookBlock, RuledNotebookPageBlock } from '@/services/lego_blocks/units/ruledNotebookPaginationBlock'

export interface NotebookPageInkBlock {
  enabled: boolean
  mode: InkOverlayMode
  /** The strokes that belong to a block of this page, which is counted from the page's first. */
  pageStrokes: Array<{ stroke: InkStroke; pageBlockIndex: number }>
  onStrokeCommit: (draft: InkStrokeDraft) => void
  onStrokesErase: (strokeIds: string[]) => void
  penColor: string
  penWidth: number
  pressureSensitive: boolean
}

/* Ink on the ruled notebook. A stroke belongs to a block of the text, by the
   block's words, so it moves along when the note is cut into other pages. */
export function useNotebookInkBlock({ blocks, pages, strokes, changeStrokes, tool, pen }: {
  blocks: RuledNotebookBlock[]
  pages: RuledNotebookPageBlock[]
  tool: 'off' | 'pen' | 'eraser'
  pen: ExcalidrawPenDefaultsBlock
} & Pick<RuledNotebookFileBlock, 'strokes' | 'changeStrokes'>): (pageIndex: number) => NotebookPageInkBlock {
  const blockTexts = useMemo(() => blocks.map((block) => block.source), [blocks])

  /** The block each stroke is at now. None: its text is gone. */
  const blockOfStroke = useMemo(() => new Map(
    strokes.length === 0 ? [] : resolveInkAnchorsBlock(strokes, { blockTexts }).map((found) => [found.strokeId, found.blockIndex]),
  ), [blockTexts, strokes])

  const draw = useCallback((blockIndex: number, draft: InkStrokeDraft) => {
    if (blockIndex < 0 || blockIndex >= blockTexts.length) return
    const { anchorText, anchorContext } = buildAnchorForBlockIndex(blockTexts, blockIndex)
    const stroke: InkStroke = {
      id: createInkStrokeIdBlock(),
      anchorText,
      anchorContext,
      type: 'freedraw',
      x: draft.x,
      y: draft.y,
      width: draft.width,
      height: draft.height,
      points: draft.points,
      pressures: draft.pressures,
      simulatePressure: draft.simulatePressure,
      strokeColor: inkColorWithOpacityBlock(pen.strokeColor, pen.opacity),
      strokeWidth: pen.strokeWidth,
      opacity: pen.opacity,
      createdAt: Date.now(),
    }
    changeStrokes((before) => [...before, stroke])
  }, [blockTexts, changeStrokes, pen])

  const erase = useCallback((strokeIds: string[]) => {
    const drop = new Set(strokeIds)
    changeStrokes((before) => (before.some((stroke) => drop.has(stroke.id)) ? before.filter((stroke) => !drop.has(stroke.id)) : before))
  }, [changeStrokes])

  return useCallback((pageIndex) => {
    const first = pages.slice(0, pageIndex).reduce((count, page) => count + page.blocks.length, 0)
    const count = pages[pageIndex]?.blocks.length ?? 0
    return {
      enabled: tool !== 'off',
      mode: tool === 'eraser' ? 'eraser' : 'pen',
      pageStrokes: strokes.flatMap((stroke) => {
        const at = blockOfStroke.get(stroke.id) ?? -1
        return at >= first && at < first + count ? [{ stroke, pageBlockIndex: at - first }] : []
      }),
      onStrokeCommit: (draft) => draw(first + draft.blockIndex, draft),
      onStrokesErase: erase,
      penColor: pen.strokeColor,
      penWidth: pen.strokeWidth,
      pressureSensitive: pen.pressureSensitive,
    }
  }, [blockOfStroke, draw, erase, pages, pen, strokes, tool])
}
