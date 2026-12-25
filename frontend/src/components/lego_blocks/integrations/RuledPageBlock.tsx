import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { useFormulaPluginsBlock } from '@/components/lego_blocks/hooks/shared/useFormulaPluginsBlock'
import type { NotebookPageInkBlock } from '@/components/lego_blocks/hooks/shared/useNotebookInkBlock'
import InkOverlayBlock, { type RenderableInkStroke } from '@/components/lego_blocks/integrations/InkOverlayBlock'
import TikzDiagramBlock from '@/components/lego_blocks/units/TikzDiagramBlock'
import { cn } from '@/lib/utils'
import { markdownMathRemarkPluginsBlock } from '@/services/lego_blocks/integrations/markdownMathOnDemandBlock'
import { ruledNotebookSideBlock, type RuledNotebookBlock, type RuledNotebookPageBlock } from '@/services/lego_blocks/units/ruledNotebookPaginationBlock'

const REMARK_PLUGINS = [remarkGfm, ...markdownMathRemarkPluginsBlock]

const MARKDOWN_COMPONENTS: Components = {
  code: ({ className, children, ...props }) => {
    const lang = /language-(\w+)/.exec(className || '')?.[1]
    if (lang === 'tikz') {
      const source = Array.isArray(children) ? children.join('') : String(children ?? '')
      return <TikzDiagramBlock source={source.replace(/\n$/, '')} />
    }
    return <code className={className} {...props}>{children}</code>
  },
}

function NotebookTextBlock({ source }: { source: string }) {
  const formulaPlugins = useFormulaPluginsBlock(source)
  return <ReactMarkdown remarkPlugins={REMARK_PLUGINS} rehypePlugins={formulaPlugins} components={MARKDOWN_COMPONENTS}>{source}</ReactMarkdown>
}

interface RuledPageBlockProps {
  page: RuledNotebookPageBlock | null
  index: number
  title: string
  className?: string
  /** A date jotted into the margin, to the left of the red line. */
  marginDate?: string | null
  ink?: NotebookPageInkBlock
}

/** One page of the ruled notebook. */
export function RuledPageBlock({ page, index, title, className, marginDate, ink }: RuledPageBlockProps) {
  const side = ruledNotebookSideBlock(index)
  const paperRef = useRef<HTMLDivElement | null>(null)
  const blockRefs = useRef<Array<HTMLDivElement | null>>([])
  /* Once more after the blocks are there, for the ink to be placed on them. */
  const [, setLayoutVersion] = useState(0)

  useLayoutEffect(() => {
    blockRefs.current = blockRefs.current.slice(0, page?.blocks.length ?? 0)
    setLayoutVersion((version) => version + 1)
  }, [page])

  const getBlockRectLocal = useCallback((blockIdx: number) => {
    const blockEl = blockRefs.current[blockIdx]
    const paperEl = paperRef.current
    if (!blockEl || !paperEl) return null
    const b = blockEl.getBoundingClientRect()
    const p = paperEl.getBoundingClientRect()
    return { left: b.left - p.left, top: b.top - p.top, width: b.width, height: b.height }
  }, [])

  /* Measured at every render: the page may have been laid out anew. */
  const renderableStrokes = (ink?.pageStrokes ?? []).map(({ stroke, pageBlockIndex }): RenderableInkStroke => ({
    stroke,
    blockRect: getBlockRectLocal(pageBlockIndex),
  }))

  const hitTestBlock = useCallback((x: number, y: number) => {
    /* Two-pass: first try direct hit (point inside a block). If the user
       drew in a margin, on whitespace between blocks, or below the last
       block, fall back to the block closest by vertical distance — that
       way annotations work anywhere on the page, not just on text. */
    let bestIdx = -1
    let bestRect: { left: number; top: number; width: number; height: number } | null = null
    let bestDist = Infinity
    for (let i = 0; i < blockRefs.current.length; i++) {
      const rect = getBlockRectLocal(i)
      if (!rect) continue
      if (x >= rect.left && x <= rect.left + rect.width && y >= rect.top && y <= rect.top + rect.height) {
        return { blockIndex: i, blockRect: rect }
      }
      const centerY = rect.top + rect.height / 2
      const dist = Math.abs(y - centerY)
      if (dist < bestDist) {
        bestDist = dist
        bestIdx = i
        bestRect = rect
      }
    }
    if (bestIdx >= 0 && bestRect) {
      return { blockIndex: bestIdx, blockRect: bestRect }
    }
    return null
  }, [getBlockRectLocal])

  if (!page) return null
  return (
    <div
      className={cn(
        'ltm-ruled-notebook-page-frame',
        side === 'right' ? 'ltm-ruled-notebook-page-right' : 'ltm-ruled-notebook-page-left',
        className,
      )}
    >
      <div className="ltm-ruled-notebook-page-meta">
        <span>{title}</span>
        <span>Page {index + 1}</span>
      </div>
      <div ref={paperRef} className="ltm-ruled-notebook-paper relative">
        {marginDate ? (
          <div className="ltm-ruled-notebook-margin-date" aria-label={`Created ${marginDate}`}>
            {marginDate}
          </div>
        ) : null}
        <div className="ltm-ruled-notebook-content">
          {page.blocks.map((block, blockIdx) => (
            <div
              key={blockIdx}
              ref={(el) => { blockRefs.current[blockIdx] = el }}
              data-block-idx={blockIdx}
            >
              <NotebookTextBlock source={block.source} />
            </div>
          ))}
        </div>
        {ink ? (
          <InkOverlayBlock
            enabled={ink.enabled}
            mode={ink.mode}
            renderableStrokes={renderableStrokes}
            hitTestBlock={hitTestBlock}
            onStrokeCommit={ink.onStrokeCommit}
            onStrokesErase={ink.onStrokesErase}
            penColor={ink.penColor}
            penWidth={ink.penWidth}
            pressureSensitive={ink.pressureSensitive}
          />
        ) : null}
      </div>
      <div className="ltm-ruled-notebook-footer">
        <span>{side}</span>
        <span>{index + 1}</span>
      </div>
    </div>
  )
}

/** Every block on a page nobody sees, as wide as the real one, to measure how
 *  many fit. */
export function RuledMeasurePageBlock({ blocks, paperRef, blocksRef }: {
  blocks: RuledNotebookBlock[]
  paperRef: RefObject<HTMLDivElement>
  blocksRef: RefObject<HTMLDivElement>
}) {
  return (
    <div aria-hidden="true" className="ltm-ruled-notebook-measure-host">
      <div className="ltm-ruled-notebook-page-frame ltm-ruled-notebook-page-right">
        <div className="ltm-ruled-notebook-page-meta">
          <span>&nbsp;</span>
          <span>Page 0</span>
        </div>
        <div className="ltm-ruled-notebook-paper" ref={paperRef}>
          <div className="ltm-ruled-notebook-content" ref={blocksRef}>
            {blocks.map((block, idx) => (
              <div key={idx} className="ltm-ruled-notebook-measure-block">
                <NotebookTextBlock source={block.source} />
              </div>
            ))}
          </div>
        </div>
        <div className="ltm-ruled-notebook-footer">
          <span>right</span>
          <span>0</span>
        </div>
      </div>
    </div>
  )
}
