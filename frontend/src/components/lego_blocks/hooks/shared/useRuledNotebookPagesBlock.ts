import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  paginateBlocksByHeightBlock,
  ruledNotebookTurnBlock,
  type RuledNotebookBlock,
  type RuledNotebookPageBlock,
} from '@/services/lego_blocks/units/ruledNotebookPaginationBlock'

const PAGE_TURN_MS = 640

/** A note cut into pages that fit the paper, measured on a hidden page. */
export function useRuledNotebookPagesBlock(blocks: RuledNotebookBlock[]) {
  const [pages, setPages] = useState<RuledNotebookPageBlock[]>([])
  const paperRef = useRef<HTMLDivElement>(null)
  const blocksRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (blocks.length === 0) {
      setPages([{ index: 0, source: '', blocks: [] }])
      return
    }
    const paperEl = paperRef.current
    const blocksEl = blocksRef.current
    if (!paperEl || !blocksEl) return

    const compute = () => {
      const paperPx = paperEl.clientHeight
      if (!paperPx) return
      const contentStyle = window.getComputedStyle(blocksEl)
      const lineHeightPx = parseFloat(contentStyle.lineHeight || '0') || 0
      // Keep pagination slightly conservative so subpixel line boxes and
      // font-rendering differences do not push the final live lines below the
      // paper's clipping edge.
      const pageBudgetPx = Math.max(0, paperPx - Math.max(4, Math.round(lineHeightPx * 0.35)))
      const blockEls = Array.from(blocksEl.children) as HTMLElement[]
      const heights = blockEls.map((el) => {
        const rect = el.getBoundingClientRect()
        const style = window.getComputedStyle(el)
        const marginBottom = parseFloat(style.marginBottom || '0') || 0
        return rect.height + marginBottom
      })
      setPages(paginateBlocksByHeightBlock(blocks, heights, pageBudgetPx))
    }

    compute()
    const ro = new ResizeObserver(() => compute())
    ro.observe(paperEl)
    ro.observe(blocksEl)
    return () => ro.disconnect()
  }, [blocks])

  return { pages, paperRef, blocksRef }
}

/** A page being turned: how it moves, and which one it was. */
export interface NotebookTurnBlock {
  kind: 'page-over' | 'page-slide'
  direction: 'forward' | 'backward'
  fromIndex: number
}

/** Which page is open, and turning it, by button or by key. */
export function usePageTurnBlock(path: string, pageCount: number) {
  const [pageIndex, setPageIndex] = useState(0)
  const [turning, setTurning] = useState<NotebookTurnBlock | null>(null)

  const goTo = useCallback((index: number) => {
    setPageIndex(index)
    setTurning(null)
  }, [])
  useEffect(() => goTo(0), [goTo, path])

  useEffect(() => {
    if (!turning) return
    const timeout = window.setTimeout(() => setTurning(null), PAGE_TURN_MS)
    return () => window.clearTimeout(timeout)
  }, [turning])

  const turn = useCallback((direction: NotebookTurnBlock['direction']) => {
    setPageIndex((current) => {
      const next = direction === 'forward' ? current + 1 : current - 1
      if (next < 0 || next >= pageCount) return current
      setTurning({ kind: ruledNotebookTurnBlock(current, direction), direction, fromIndex: current })
      return next
    })
  }, [pageCount])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      if (event.key === 'ArrowRight' || event.key === 'PageDown') {
        event.preventDefault()
        turn('forward')
      }
      if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
        event.preventDefault()
        turn('backward')
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [turn])

  return { pageIndex, turning, turn, goTo }
}
